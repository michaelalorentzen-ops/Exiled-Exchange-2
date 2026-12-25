<script setup lang="ts">
import {
  suggest,
  suggestionSearch,
  groupAsks,
  checkedItems,
  recent,
  remember,
} from "./suggestions";
import { ref, computed, watch, onUnmounted, onMounted } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig, saveConfig } from "@/web/Config";
import { usePoeninja } from "@/web/background/Prices";
import { getCurrencyDetailsId } from "./trends/getDetailsId";
import {
  requestTradeResultList,
  requestResults,
} from "./trade/pathofexile-trade";
import type { ItemFilters } from "./filters/interfaces";
import { batchChance, floors, outcomes, poolFor, type Orb } from "./odds";
import {
  amount,
  matchTier,
  project,
  quoteRequest,
  quoteSummary,
  sameBase,
  type Inputs,
  type Roll,
  type Plan,
} from "./profit";
const props = defineProps<{ item: ParsedItem; filters: ItemFilters }>();
const config = AppConfig();
const ninja = usePoeninja();
const identity = {
  league: props.filters.trade.league,
  realm: config.realm,
  base: props.item.info.refName,
  level: props.item.itemLevel!,
};
const plans = computed(() =>
  (AppConfig().craftPlans ?? [])
    .filter((p) => p.realm === identity.realm && p.league === identity.league)
    .slice()
    .sort((a, b) => b.net - a.net),
);
const saved = plans.value
  .filter((p) => sameBase(identity, p))
  .sort((a, b) => b.at - a.at)[0];
const orb = ref<Orb>(saved?.orb ?? "Perfect");
const tab = ref<"Odds" | "Profit" | "Compare">("Odds");
const count = ref(saved?.count ?? 6);
const selected = ref<string[]>([]);
const term = ref("");
const model = computed(() =>
  outcomes(poolFor(props.item) ?? "", identity.level, orb.value),
);
const picked = computed(() =>
  model.value.rows.filter((r) => selected.value.includes(r.id)),
);
const visible = computed(() =>
  model.value.rows.filter(
    (r) =>
      (term.value.trim() || !suggestedIds.value.includes(r.id)) &&
      r.label.toLowerCase().includes(term.value.trim().toLowerCase()),
  ),
);
const chance = computed(() => picked.value.reduce((p, r) => p + r.p, 0));
const valid = computed(
  () =>
    Number.isInteger(count.value) && count.value >= 1 && count.value <= 9999,
);
const pct = (p: number) =>
  p > 0 && p < 0.0001 ? "<0.01%" : (p * 100).toFixed(2) + "%";
const fmt = (v: number) => Number(v.toPrecision(4)).toString();
const field = (n: number) => Number(n.toPrecision(6));
const prices = ref<Inputs>({});
const notes = ref<Record<string, string>>({});
const discount = ref(0);
const message = ref("");
const pending = ref("");
let version = 0;
onUnmounted(() => version++);
function market(name: string) {
  if (
    !name ||
    AppConfig().leagueId !== identity.league ||
    identity.realm !== "pc-ggg"
  )
    return;
  const value = ninja.findPriceByQuery({ ns: "ITEM", name })?.primaryValue;
  return value && value > 0 && Number.isFinite(value) ? value : undefined;
}
const customDiv = ref<number | "">("");
function inEx(name: string) {
  if (name === "Divine Orb" && amount(customDiv.value) && customDiv.value > 0)
    return customDiv.value;
  if (AppConfig().leagueId !== identity.league || identity.realm !== "pc-ggg")
    return;
  const ex = market("Exalted Orb");
  const rate = ex
    ? 1 / ex
    : ninja.xchgRateCurrency.value?.id === "exalted"
      ? ninja.xchgRate.value
      : undefined;
  const value = name === "Divine Orb" ? 1 : market(name);
  return rate && value ? rate * value : undefined;
}
function orbRate(kind: Orb) {
  ninja.initialLoading();
  return inEx((kind === "Normal" ? "" : kind + " ") + "Orb of Transmutation");
}
const orbCost = computed(() => orbRate(orb.value));
const divCost = computed(() => {
  ninja.initialLoading();
  return inEx("Divine Orb");
});
function useOrb() {
  if (orbCost.value) {
    prices.value.orb = field(orbCost.value);
    notes.value.orb = "EE2 / poe.ninja";
  }
}
watch(orbCost, () => {
  if (prices.value.orb === undefined) useOrb();
});
const autoPrices = ref(config.autoCraftPrices !== false);
const autoNote = ref("");
const suggestions = computed(() =>
  suggest(poolFor(props.item) ?? "", model.value.rows, prices.value),
);
const suggestedIds = computed(() => suggestions.value.map((r) => r.id));
function useSuggested() {
  selected.value = suggestedIds.value.slice();
  term.value = "";
}
function setAuto() {
  AppConfig().autoCraftPrices = autoPrices.value;
  saveConfig();
  if (!autoPrices.value && pending.value === "auto") {
    version++;
    pending.value = "";
    autoNote.value = "";
  }
}
async function preview() {
  const item = props.item;
  if (checkedItems.has(item)) return;
  checkedItems.add(item);
  if (
    !autoPrices.value ||
    !identity.league ||
    !suggestions.value.length ||
    pending.value
  )
    return;
  const token = ++version;
  pending.value = "auto";
  autoNote.value = "Checking suggested hits…";
  try {
    const exact = props.filters.searchExact;
    const query = suggestionSearch(
      exact.baseTypeTrade ?? exact.baseType,
      identity.level,
      item,
      suggestions.value,
    );
    if (!query) {
      autoNote.value = "Manual prices only";
      return;
    }
    const { body, targets } = query;
    const key = JSON.stringify([
      identity,
      customDiv.value,
      Array.from(targets.keys())
        .sort()
        .map((k) => targets.get(k)!.stat),
    ]);
    const cached = recent(key);
    const quotes: Record<string, { median: number; sellers: number }> =
      cached?.prices ?? {};
    if (!cached) {
      const search = await requestTradeResultList(body, identity.league);
      if (token !== version) return;
      const listings = search.result.length
        ? await requestResults(search.id, search.result.slice(0, 10), {
            accountName: config.accountName,
          })
        : [];
      if (token !== version) return;
      for (const [id, group] of groupAsks(targets, listings, item)) {
        const { sample } = quoteSummary(group, true, (tag) =>
          inEx(
            tag === "divine" ? "Divine Orb" : getCurrencyDetailsId(tag).name,
          ),
        );
        if (sample)
          quotes[id] = { median: sample.median, sellers: sample.sellers };
      }
      remember(key, quotes);
    }
    let priced = 0;
    for (const { row } of targets.values()) {
      if (notes.value[row.id]?.startsWith("Auto · ")) {
        notes.value[row.id] = "";
        prices.value[row.id] = undefined;
      }
    }
    for (const [id, q] of Object.entries(quotes)) {
      if (prices.value[id] !== undefined) continue;
      const thin = q.sellers < 3;
      notes.value[id] =
        "Auto · " +
        q.sellers +
        " sellers · " +
        (thin ? fmt(q.median) + " ex · thin sample" : "median ask");
      if (!thin) {
        prices.value[id] = field(q.median);
        priced++;
      }
    }
    autoNote.value =
      (cached ? "Cached · " : "") +
      priced +
      "/" +
      targets.size +
      " new prices · first 10 combined asks";
  } catch (e) {
    if (token === version)
      autoNote.value =
        "Trade unavailable · " +
        (e instanceof Error ? e.message : "retry under Profit");
  } finally {
    if (token === version) pending.value = "";
  }
}

const drafts = new Map<
  Orb,
  {
    ids: string[];
    values: Inputs;
    notes: Record<string, string>;
    discount: number;
  }
>();
watch(
  orb,
  (o, prev) => {
    version++;
    autoNote.value = "";
    if (pending.value && pending.value !== "auto")
      notes.value[pending.value] = "Check interrupted";
    pending.value = "";
    term.value = "";
    message.value = "";
    if (prev)
      drafts.set(prev, {
        ids: selected.value,
        values: prices.value,
        notes: notes.value,
        discount: discount.value,
      });
    const draft = drafts.get(o);
    const plan = plans.value.find((p) => sameBase(identity, p) && p.orb === o);
    selected.value = draft?.ids ?? plan?.ids.slice() ?? [];
    const fresh = plan && Date.now() - plan.at < 3600000;
    prices.value = draft?.values ?? (fresh ? { ...plan.prices } : {});
    notes.value = draft?.notes ?? {};
    discount.value = draft?.discount ?? plan?.discount ?? 0;
    if (!draft && plan)
      message.value = fresh
        ? "Saved inputs · " + new Date(plan.at).toLocaleTimeString()
        : "Saved targets · prices over 1h old cleared";
    if (prices.value.orb === undefined) useOrb();
    if (!draft && !plan) useSuggested();
  },
  { immediate: true },
);
onMounted(() => {
  return preview();
});
watch(
  () => props.item,
  () => {
    tab.value = "Odds";
    term.value = "";
    if (!pending.value) return preview();
  },
);
const topValue = computed(() => {
  const priced = suggestions.value.filter((r) => amount(prices.value[r.id]));
  return {
    count: priced.length,
    gross: priced.reduce((sum, r) => sum + r.p * Number(prices.value[r.id]), 0),
  };
});
const result = computed(() =>
  project(picked.value, prices.value, count.value, discount.value),
);
const alternatives = computed(() =>
  Object.keys(floors).map((key) => {
    const kind = key as Orb;
    const eligible = outcomes(
      poolFor(props.item) ?? "",
      identity.level,
      kind,
    ).rows.filter((r) => selected.value.includes(r.id));
    const cost =
      kind === orb.value
        ? prices.value.orb
        : (drafts.get(kind)?.values.orb ?? orbRate(kind));
    const estimate = project(
      eligible,
      { ...prices.value, orb: cost ?? 0 },
      count.value,
      discount.value,
    );
    return { kind, cost, estimate };
  }),
);
function save() {
  const r = result.value;
  if (!r) return;
  const ids = picked.value.map((row) => row.id);
  const plan: Plan = {
    ...identity,
    orb: orb.value,
    ids,
    count: count.value,
    discount: discount.value,
    prices: Object.fromEntries(
      ["base", "orb", ...ids].map((id) => [id, prices.value[id]]),
    ),
    at: Date.now(),
    net: r.net,
    coverage: r.coverage,
    labels: picked.value.map((row) => row.label),
  };
  const c = AppConfig();
  c.craftPlans = [
    plan,
    ...(c.craftPlans ?? []).filter(
      (p) => !(sameBase(identity, p) && p.orb === orb.value),
    ),
  ].slice(0, 30);
  saveConfig();
  message.value = "Plan saved · see Compare";
}
function remove(plan: Plan) {
  const c = AppConfig();
  c.craftPlans = c.craftPlans?.filter((p) => p !== plan);
  saveConfig();
}
async function lookup(row?: Roll) {
  if (pending.value) return;
  const id = row?.id ?? "base";
  const token = ++version;
  pending.value = id;
  notes.value[id] = "Checking…";
  prices.value[id] = "";
  try {
    if (!identity.league) throw Error("Select a league first");
    const exact = props.filters.searchExact;
    const body = quoteRequest(
      exact.baseTypeTrade ?? exact.baseType,
      identity.level,
      props.item,
      row?.label,
    );
    const search = await requestTradeResultList(body, identity.league);
    if (token !== version) return;
    if (!search.result.length) {
      notes.value[id] = "No matches in " + identity.league;
      return;
    }
    const listings = await requestResults(
      search.id,
      search.result.slice(0, 10),
      { accountName: config.accountName },
    );
    if (token !== version) return;
    const { sample, total, clean, skipped } = quoteSummary(
      listings,
      !!row,
      (tag) =>
        inEx(tag === "divine" ? "Divine Orb" : getCurrencyDetailsId(tag).name),
    );
    const info =
      clean +
      "/" +
      total +
      " clean" +
      (skipped ? " · " + skipped + " unconverted" : "");
    if (!sample) {
      notes.value[id] = info + " · No usable price";
      return;
    }
    const thin = sample.sellers < 3;
    notes.value[id] =
      sample.sellers +
      " sellers · median " +
      fmt(sample.median) +
      " ex · " +
      info +
      (thin ? " · Thin, enter manually" : "");
    if (!thin) prices.value[id] = field(sample.median);
  } catch (e) {
    if (token === version)
      notes.value[id] = e instanceof Error ? e.message : "Trade failed";
  } finally {
    if (token === version) pending.value = "";
  }
}
</script>
<template>
  <details open class="odds bg-gray-900 px-3 py-2 text-sm" @keydown.stop>
    <summary class="cursor-pointer text-yellow-400">
      Transmute odds · {{ orb }} · {{ model.rows.length }} outcomes
    </summary>
    <template v-if="model.rows.length">
      <div class="my-1 flex items-center gap-2">
        <button
          v-for="(_, name) in floors"
          :key="name"
          class="btn"
          :class="{ 'text-yellow-400': orb === name }"
          @click="orb = name"
        >
          {{ name }}
        </button>
        <label class="ml-auto"
          >Bases
          <input
            v-model.number="count"
            type="number"
            min="1"
            max="9999"
            style="width: 4rem"
        /></label>
      </div>
      <div class="mb-1 flex gap-2">
        <button
          v-for="name in ['Odds', 'Profit', 'Compare'] as const"
          :key="name"
          class="btn"
          :class="{ 'text-yellow-400': tab === name }"
          @click="tab = name"
        >
          {{ name }}{{ name === "Profit" ? " (" + picked.length + ")" : "" }}
        </button>
        <span class="ml-auto truncate">{{ identity.league }}</span>
      </div>
      <template v-if="tab === 'Odds'">
        <div class="flex items-center gap-2">
          <strong class="text-yellow-400">Suggested hits</strong
          ><button class="underline" @click="useSuggested">Select top 3</button>
          <label class="ml-auto"
            ><input type="checkbox" v-model="autoPrices" @change="setAuto" />
            Auto Trade</label
          >
        </div>
        <div class="text-xs text-gray-400">
          Price × chance first · Unpriced suggestions use base rules
        </div>
        <div v-if="!term.trim()">
          <label
            v-for="r in suggestions"
            :key="r.id"
            class="flex cursor-pointer items-center gap-2 border-b border-gray-700 py-1 hover:bg-gray-700"
          >
            <input type="checkbox" v-model="selected" :value="r.id" />
            <span class="grow"
              ><strong>T{{ r.tier }} {{ r.label }}</strong>
              <span
                class="block text-xs"
                :class="
                  amount(prices[r.id]) ? 'text-green-400' : 'text-gray-400'
                "
              >
                <template v-if="amount(prices[r.id])"
                  >{{ fmt(Number(prices[r.id])) }} ex · Gross EV
                  {{ fmt(r.p * Number(prices[r.id])) }} ex ·
                  {{ notes[r.id] || "Input" }}</template
                >
                <template v-else>{{
                  notes[r.id] || "Base rule · price unknown"
                }}</template>
              </span></span
            >
            <strong class="text-yellow-400">{{ pct(r.p) }}</strong>
          </label>
          <div v-if="topValue.count" class="text-xs text-yellow-400">
            Gross EV {{ fmt(topValue.gross) }} ex / try before costs ·
            {{ topValue.count }}/{{ suggestions.length }} priced
          </div>
          <div class="text-xs text-gray-400">
            {{
              autoNote ||
              (autoPrices
                ? "Check individual prices under Profit"
                : "Automatic lookup off")
            }}
          </div>
        </div>
        <div class="text-gray-400">
          Model estimate{{
            model.estimated ? " · Includes inferred weights" : ""
          }}
          · P prefix / S suffix
        </div>
        <input
          class="my-1 w-full"
          v-model="term"
          placeholder="Search all mods"
        />
        <div
          class="overflow-y-auto"
          :style="{ maxHeight: term.trim() ? '20vh' : '10vh' }"
          @wheel.stop
        >
          <label
            v-for="r in visible"
            :key="r.id"
            class="flex cursor-pointer items-center gap-2 py-1 hover:bg-gray-700"
            :title="'Requires iLvl ' + r.min + ' · Weight ' + r.weight"
          >
            <input type="checkbox" v-model="selected" :value="r.id" />
            <span class="whitespace-nowrap text-gray-400"
              >{{ r.side }} T{{ r.tier }}</span
            >
            <span>{{ r.label }}</span>
            <strong class="ml-auto text-yellow-400">{{ pct(r.p) }}</strong>
          </label>
          <span v-if="!visible.length"
            >No matching rolls at this level with this orb.</span
          >
        </div>
        <div v-if="chance" class="mt-1">
          <button class="float-right underline" @click="selected = []">
            Clear ({{ selected.length }})
          </button>
          Any selected · {{ pct(chance) }} per orb · 1 in
          {{ (1 / chance).toFixed(1) }}<br />
          <strong v-if="valid"
            >At least one in {{ count }} identical bases ·
            {{ pct(batchChance(chance, count)) }}</strong
          >
          <span v-else>Enter 1 to 9999 identical bases.</span>
        </div>
        <div v-else class="mt-1">
          Select one or more tiers to calculate combined odds.
        </div>
      </template>
      <template v-else-if="tab === 'Profit'">
        <div class="text-gray-400">
          All prices in ex ·
          {{ model.estimated ? "Inferred weights" : "Model estimate" }} · iLvl ≥
          {{ identity.level }}
        </div>
        <div class="my-1 grid grid-cols-3 gap-2">
          <label
            >Base
            <input
              v-model.number="prices.base"
              :disabled="pending === 'base'"
              @input="notes.base = ''"
              type="number"
              min="0"
              placeholder="ex"
          /></label>
          <label
            >Orb
            <input
              v-model.number="prices.orb"
              @input="notes.orb = ''"
              type="number"
              min="0"
              placeholder="ex"
          /></label>
          <label
            >Discount %
            <input v-model.number="discount" type="number" min="0" max="100"
          /></label>
          <button class="btn" :disabled="!!pending" @click="lookup()">
            Check base
          </button>
          <button class="btn col-span-2" :disabled="!orbCost" @click="useOrb">
            {{
              orbCost
                ? "poe.ninja · " + fmt(orbCost) + " ex"
                : "No orb rate · enter cost"
            }}
          </button>
        </div>
        <div class="flex items-center gap-2">
          <label
            >1 div in ex
            <input
              type="number"
              style="width: 6rem"
              v-model.number="customDiv"
              :placeholder="divCost ? fmt(divCost) : 'optional'"
              min="0"
          /></label>
          <span v-if="divCost">{{ fmt(divCost) }} ex · next lookup</span>
        </div>
        <div v-if="notes.base" class="text-gray-400">{{ notes.base }}</div>
        <div v-if="!picked.length">Select desired tiers under Odds first.</div>
        <div class="overflow-y-auto" style="max-height: 16vh" @wheel.stop>
          <div
            v-for="r in picked"
            :key="r.id"
            class="border-t border-gray-700 py-1"
          >
            <div>{{ r.label }} · {{ pct(r.p) }}</div>
            <div class="flex items-center gap-2">
              <input
                v-model.number="prices[r.id]"
                :disabled="pending === r.id"
                @input="notes[r.id] = ''"
                type="number"
                min="0"
                placeholder="Sale ex"
                style="width: 6rem"
              />
              <button
                v-if="matchTier(r.label, item)"
                :disabled="!!pending"
                class="btn"
                @click="lookup(r)"
              >
                Check Trade</button
              ><span v-else>Manual</span>
              <span v-if="amount(prices[r.id])" class="ml-auto"
                >Gross EV {{ fmt(r.p * Number(prices[r.id])) }}</span
              >
            </div>
            <div class="text-gray-400">{{ notes[r.id] }}</div>
          </div>
        </div>
        <div v-if="result" class="mt-1">
          <button class="btn float-right" :disabled="!!pending" @click="save">
            Save plan
          </button>
          <strong :class="result.net > 0 ? 'text-green-400' : 'text-orange-400'"
            >Net {{ fmt(result.net) }} ex / try · {{ fmt(result.batch) }} ex /
            {{ count }}</strong
          >
          <div>
            Max base price {{ fmt(result.proceeds - Number(prices.orb)) }} ex ·
            Expected return {{ fmt(result.proceeds) }} ex
          </div>
          <div>
            Budget {{ fmt(result.budget) }} ex · Break-even
            {{ fmt(result.breakEven) }} ex per priced hit after discount
          </div>
          <div>
            {{ result.priced }}/{{ picked.length }} priced ·
            {{ pct(result.coverage) }} per try ·
            {{ pct(1 - batchChance(result.coverage, count)) }} no priced hit in
            {{ count }}
          </div>
        </div>
        <div v-else>
          Enter base cost, orb cost and at least one sale price. Use 0 for free
          inputs. Check count and discount.
        </div>
        <details v-if="result" class="my-1">
          <summary class="cursor-pointer text-yellow-400">
            Compare all orbs for these exact tiers
          </summary>
          <table class="w-full text-left">
            <thead>
              <tr>
                <th>Orb</th>
                <th>Hit</th>
                <th>Cost</th>
                <th>Net / try</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="a in alternatives" :key="a.kind">
                <td>{{ a.kind }}</td>
                <td>{{ a.estimate ? pct(a.estimate.coverage) : "—" }}</td>
                <td>{{ amount(a.cost) ? fmt(a.cost) : "—" }}</td>
                <td>
                  {{ a.estimate && amount(a.cost) ? fmt(a.estimate.net) : "—" }}
                </td>
              </tr>
            </tbody>
          </table>
          Same base and sale prices. Orb costs use current inputs or poe.ninja.
          A dash means no price or no matching priced tiers.
        </details>
        <p v-if="message" class="text-yellow-400">{{ message }}</p>
        <p class="text-gray-400">
          Other outcomes count as zero. Asks, not sales. Median of up to 5
          cheapest distinct sellers from first 10. Check replaces input.
        </p>
      </template>
      <div v-else>
        <p>
          Saved estimates · ranked by net ex per try · {{ identity.league }}
        </p>
        <p v-if="!plans.length">
          Use Save plan under Profit to compare bases and orbs.
        </p>
        <div
          v-for="plan in plans"
          :key="JSON.stringify([plan.base, plan.level, plan.orb])"
          class="border-t border-gray-700 py-2"
        >
          <button class="float-right underline" @click="remove(plan)">
            Remove
          </button>
          <strong class="text-yellow-400"
            >{{ plan.base }} · {{ plan.level }} · {{ plan.orb }}</strong
          >
          <div>
            {{ fmt(plan.net) }} ex / try · {{ pct(plan.coverage) }} priced ·
            {{ new Date(plan.at).toLocaleString() }}
          </div>
          <details>
            <summary class="cursor-pointer">
              Inputs · {{ plan.labels.length }} targets
            </summary>
            <div>
              Base {{ plan.prices.base }} · Orb {{ plan.prices.orb }} · Discount
              {{ plan.discount }}%
            </div>
            <div v-for="(label, i) in plan.labels" :key="plan.ids[i]">
              {{ label }} ·
              {{
                plan.prices[plan.ids[i]] === ""
                  ? "—"
                  : (plan.prices[plan.ids[i]] ?? "—")
              }}
            </div>
          </details>
        </div>
      </div>
    </template>
    <div v-else>No reliable pool for this base or socket setup.</div>
  </details>
</template>
<style scoped>
.odds {
  max-height: 49vh;
  overflow-y: auto;
  flex-shrink: 0;
}
.odds input:not([type="checkbox"]) {
  background: #151719;
  color: white;
  padding: 0.15rem 0.35rem;
  border: 1px solid #525252;
}
.odds input[type="checkbox"] {
  appearance: auto;
  accent-color: #ecc94b;
  flex-shrink: 0;
}
.odds input[type="number"] {
  width: 100%;
}
.odds button:disabled {
  opacity: 0.55;
}
</style>

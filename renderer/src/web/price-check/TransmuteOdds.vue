<script setup lang="ts">
import { ref, computed, watch } from "vue";
import type { ParsedItem } from "@/parser";
import { batchChance, floors, outcomes, poolFor, type Orb } from "./odds";
const props = defineProps<{ item: ParsedItem }>();
const orb = ref<Orb>("Perfect");
const count = ref(6);
const selected = ref<string[]>([]);
const term = ref("");
watch([() => props.item, orb], () => {
  selected.value = [];
  term.value = "";
});
const model = computed(() =>
  outcomes(poolFor(props.item) ?? "", props.item.itemLevel ?? 0, orb.value),
);
const visible = computed(() =>
  model.value.rows.filter((r) =>
    r.label.toLowerCase().includes(term.value.trim().toLowerCase()),
  ),
);
const chance = computed(() =>
  model.value.rows.reduce(
    (p, r) => (selected.value.includes(r.id) ? p + r.p : p),
    0,
  ),
);
const valid = computed(
  () =>
    Number.isInteger(count.value) && count.value >= 1 && count.value <= 9999,
);
const pct = (p: number) =>
  p > 0 && p < 0.0001 ? "<0.01%" : (p * 100).toFixed(2) + "%";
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
      <div class="text-gray-400">
        Model estimate{{
          model.estimated ? " · Includes inferred weights" : ""
        }}
        · P prefix / S suffix
      </div>
      <input
        class="my-1 w-full"
        v-model="term"
        placeholder="Filter mods (e.g. Energy Shield)"
      />
      <div
        class="overflow-y-auto"
        style="max-height: min(22vh, 14rem)"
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
    <div v-else>No reliable pool for this base or socket setup.</div>
  </details>
</template>
<style scoped>
.odds {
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
</style>

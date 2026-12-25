import type { ParsedItem } from "@/parser";
import {
  matchTier,
  quoteRequest,
  type Roll,
  type Inputs,
  amount,
} from "./profit";
import type { PricingResult } from "./trade/pathofexile-trade";

// These are starter targets, not estimates of demand. Prefer the best
// accessible tier per family even when the base cannot roll the global T1.
function priority(key: string, label: string) {
  const patterns = [
    /Movement Speed$/,
    /to Level of all .*Skills$/,
    /to Spirit$/,
    /additional Projectiles?$/,
    /to Trap Limit$/,
    /to all Maximum Elemental Resistances$/,
    /additional Physical Damage Reduction$/,
    /increased Physical Damage$/,
    /increased Attack Speed$/,
    /^Adds .*Physical Damage$/,
    /more Spell Damage$/,
    /increased Cast Speed$/,
    /increased (?:maximum )?Energy Shield$/,
    /to maximum Energy Shield$/,
    /increased Block chance$/i,
    /to maximum Life$/,
    /to Chaos Resistance$/,
    /to all Elemental Resistances$/,
    /increased Rarity of Items found$/,
    /to all Attributes$/,
    /increased (Armour|Evasion Rating)$/,
    /to maximum Mana$/,
    /Resistance$/,
  ];
  if (key === "Amulets" && label.endsWith("to Spirit")) return -1;
  if (key === "Rings" && label.endsWith("to all Elemental Resistances"))
    return -1;
  const index = patterns.findIndex((p) => p.test(label));
  return index === -1 ? Infinity : index;
}

export function suggest(key: string, rows: Roll[], prices: Inputs = {}) {
  const candidates = rows.filter(
    (r) => Number.isFinite(priority(key, r.label)) || amount(prices[r.id]),
  );
  const value = (r: Roll) => r.p * Number(prices[r.id] || 0);
  candidates.sort(
    (a, b) =>
      value(b) - value(a) ||
      priority(key, a.label) - priority(key, b.label) ||
      a.tier - b.tier ||
      b.p - a.p,
  );
  const selected: Roll[] = [];
  for (const row of candidates) {
    const family = row.id.split("-")[0];
    if (
      selected.some(
        (r) => r.id.split("-")[0] === family || r.label === row.label,
      )
    )
      continue;
    selected.push(row);
    if (selected.length === 3) break;
  }
  return selected;
}

type Match = NonNullable<ReturnType<typeof matchTier>>;
export function suggestionSearch(
  type: string | undefined,
  level: number,
  item: ParsedItem,
  rows: Roll[],
) {
  const targets = new Map<string, { row: Roll; stat: Match }>();
  for (const row of rows.slice(0, 3)) {
    const stat = matchTier(row.label, item);
    if (stat && !targets.has(stat.id)) targets.set(stat.id, { row, stat });
  }
  if (!targets.size) return;
  const body = quoteRequest(
    type,
    level,
    item,
    targets.values().next().value!.row.label,
  );
  body.query.stats = [
    {
      type: "count",
      value: { min: 1 },
      filters: [...targets.values()].map((t) => t.stat),
    },
  ];
  return { body, targets };
}

export function groupAsks(
  targets: Map<string, { row: Roll; stat: Match }>,
  listings: PricingResult[],
  item: ParsedItem,
) {
  const groups = new Map<string, PricingResult[]>();
  for (const listing of listings) {
    if (listing.cleanLines !== 1) continue;
    const hash = listing.explicitHash?.replace(/^explicit\./, "");
    const target = hash ? targets.get("explicit." + hash) : undefined;
    // Older responses can have display text only. Require an unambiguous
    // English stat and an in-range number before using that fallback.
    const text = listing.explicitText;
    const parsed = !hash && text ? matchTier(text, item) : undefined;
    const hit = target ?? (parsed && targets.get(parsed.id));
    if (!hit) continue;
    if (
      parsed &&
      (parsed.value.min < hit.stat.value.min ||
        parsed.value.max > hit.stat.value.max)
    )
      continue;
    const id = hit.row.id;
    const group = groups.get(id) ?? [];
    group.push(listing);
    groups.set(id, group);
  }
  return groups;
}

// Session only. Store aggregate prices, never player or listing details.
type Entry = {
  at: number;
  prices: Record<string, { median: number; sellers: number }>;
};
const cache = new Map<string, Entry>();
export function recent(key: string, now = Date.now()) {
  const entry = cache.get(key);
  if (entry && now - entry.at < 300000) return entry;
  cache.delete(key);
}
export function remember(
  key: string,
  prices: Entry["prices"],
  now = Date.now(),
) {
  cache.set(key, { prices, at: now });
  if (cache.size > 100) cache.delete(cache.keys().next().value!);
}
export const checkedItems = new WeakSet<ParsedItem>();

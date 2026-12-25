import type { ParsedItem } from "@/parser";
import source from "./transmute-data.json?raw";

type Tier = [level: number, weight: number, label: string];
const data: {
  groups: [number, Tier[]][];
  pools: Record<string, number[]>;
  estimated: string[];
} = JSON.parse(source);
const names: Record<string, string> = {
  "Helmet": "Helmets",
  "Boots": "Boots",
  "Gloves": "Gloves",
  "Body Armour": "Body_Armours",
  "Warstaff": "Quarterstaves",
  "Staff": "Staves",
  "Shield": "Tower_Shields",
  "CrestShield": "Crest_Shields",
  "Focus": "Foci",
  "TrapTool": "Traps",
};

export function poolFor(item: ParsedItem) {
  const c = item.category;
  if (
    !c ||
    item.isFractured ||
    item.augmentSockets?.augments.some(Boolean) ||
    item.info.tags.some((t) => /^no_.*_spell_mods$/.test(t))
  )
    return;
  let key = names[c] ?? c.replace(/ /g, "_") + "s";
  if (["Helmet", "Body Armour", "Gloves", "Boots"].includes(c)) {
    const a = item.info.armour;
    key +=
      "_" +
      [a?.ar && "str", a?.ev && "dex", a?.es && "int"]
        .filter(Boolean)
        .join("_");
  }
  return data.pools[key] ? key : undefined;
}

export const floors = { Perfect: 70, Greater: 44, Normal: 1 };
export type Orb = keyof typeof floors;
export function outcomes(key: string, level: number, orb: Orb) {
  const rows = (data.pools[key] ?? []).flatMap((id) => {
    const [side, tiers] = data.groups[id];
    const available = tiers.filter(([min]) => min <= level);
    // A family with no qualifying tiers retains its best accessible tier.
    return available.flatMap(([min, weight, label], index) =>
      min < floors[orb] && index < available.length - 1
        ? []
        : [
            {
              id: id + "-" + index,
              side: side === 1 ? "P" : "S",
              tier: tiers.length - index,
              min,
              weight,
              label,
            },
          ],
    );
  });
  const total = rows.reduce((sum, r) => sum + r.weight, 0);
  return {
    estimated: data.estimated.includes(key),
    rows: rows
      .map((r) => ({ ...r, p: r.weight / total }))
      .sort(
        (a, b) =>
          priority(a.label) - priority(b.label) ||
          a.tier - b.tier ||
          b.weight - a.weight,
      ),
  };
}
function priority(label: string) {
  if (/to Level of all|Movement Speed/.test(label)) return 0;
  if (
    /to maximum Energy Shield$|increased Energy Shield$|Physical Damage$/.test(
      label,
    )
  )
    return 1;
  return 2;
}
export function batchChance(p: number, n: number) {
  return 1 - Math.pow(1 - Math.min(1, p), n);
}

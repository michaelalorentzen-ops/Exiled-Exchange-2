import { beforeAll, describe, it, expect } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { outcomes } from "@/web/price-check/odds";
import {
  matchTier,
  project,
  quoteRequest,
  quoteSummary,
  sameBase,
  type Plan,
} from "@/web/price-check/profit";
import {
  cleanLines,
  type PricingResult,
} from "@/web/price-check/trade/pathofexile-trade";

describe("White base planning", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const tiara = () =>
    parseClipboard(`Item Class: Helmets
Rarity: Normal
Ancestral Tiara
--------
Energy Shield: 109
--------
Item Level: 82`)._unsafeUnwrap();
  const sword = () =>
    parseClipboard(`Item Class: Two Hand Swords
Rarity: Normal
Greatsword
--------
Physical Damage: 81-190
Critical Hit Chance: 7.50%
Attacks per Second: 1.00
--------
Item Level: 80`)._unsafeUnwrap();
  it("uses exact skill values and local ES ranges with the real EE2 database", () => {
    const item = tiara();
    const white = quoteRequest(item.info.refName, 82, item);
    expect(white.query.filters.type_filters?.filters).toEqual({
      rarity: { option: "normal" },
      ilvl: { min: 82 },
    });
    expect(white.query.stats[0].filters).toEqual([]);
    const rows = outcomes("Helmets_int", 82, "Perfect").rows;
    for (const [name, stat, min, max] of [
      ["Minion Skills", "2162097452", 2, 2],
      ["to maximum Energy Shield", "4052037485", 61, 73],
      ["% increased Energy Shield", "4015621042", 92, 100],
    ] as const) {
      const label = rows.find((r) => r.label.endsWith(name))!.label;
      const q = quoteRequest("Ancestral Tiara", 82, item, label).query;
      expect(q.filters.type_filters?.filters.rarity?.option).toBe("magic");
      expect(q.stats[0].filters).toEqual([
        { id: "explicit.stat_" + stat, value: { min, max } },
      ]);
    }
    expect(matchTier("+4 to Level of all Melee Skills", sword())).toEqual({
      id: "explicit.stat_9187492",
      value: { min: 4, max: 4 },
    });
    expect(() =>
      quoteRequest(
        "Ancestral Tiara",
        82,
        item,
        "(39–42)% increased Energy Shield +(42–49) to maximum Life",
      ),
    ).toThrow();
  });
  it("excludes modified, multiple line and unknown comparables", () => {
    const line = (v: unknown) =>
      cleanLines(v as Parameters<typeof cleanLines>[0]);
    expect(line({})).toBe(0);
    expect(line({ explicitMods: ["a"] })).toBe(1);
    expect(line({ explicitMods: ["a", "b"] })).toBe(2);
    expect(line({ explicitMods: [{ mods: [{}, {}] }] })).toBeUndefined();
    expect(line({ explicitMods: ["a"], fractured: true })).toBeUndefined();
    expect(line({ explicitMods: ["a"], socketedItems: [{}] })).toBeUndefined();
  });
  it("normalizes before deduplicating sellers and skips missing rates and own listings", () => {
    const ask = (
      name: string,
      price: number,
      currency = "exalted",
      lines = 1,
    ) =>
      ({
        accountName: name,
        priceAmount: price,
        priceCurrency: currency,
        cleanLines: lines,
        isMine: name === "me",
      }) as PricingResult;
    const q = quoteSummary(
      [
        ask("a", 1, "divine"),
        ask("b", 105),
        ask("a", 120),
        ask("c", 1),
        ask("d", 1, "chaos"),
        ask("me", 1),
        ask("e", 3, "exalted", 2),
      ],
      true,
      (id) => (id === "divine" ? 100 : undefined),
    );
    expect(q).toMatchObject({
      sample: { low: 1, median: 100, sellers: 3 },
      skipped: 1,
      clean: 6,
      total: 7,
    });
  });
  it("prices only known outcomes, subtracts costs once, includes a discount and validates inputs", () => {
    const rows = outcomes("Helmets_int", 82, "Perfect").rows.slice(0, 2);
    const prices = { base: 2, orb: 1, [rows[0].id]: 830 };
    const r = project(rows, prices, 6, 10)!;
    expect(r.coverage).toBeCloseTo(250 / 20750);
    expect(r.net).toBeCloseTo(6);
    expect(r.budget).toBe(18);
    expect(r.batch).toBeCloseTo(36);
    expect(r.breakEven).toBeCloseTo(249);
    expect(project(rows, { ...prices, base: "" }, 6, 0)).toBeUndefined();
    expect(project(rows, { ...prices, orb: -1 }, 6, 0)).toBeUndefined();
    expect(project(rows, prices, 6, 101)).toBeUndefined();
    expect(project(rows, prices, 0, 0)).toBeUndefined();
    expect(project(rows, { base: 1, orb: 0 }, 6, 0)).toBeUndefined();
  });
  it("keeps league, realm, base and level isolated", () => {
    const p = {
      league: "A",
      realm: "pc-ggg",
      level: 82,
      base: "Ancestral Tiara",
    } as Plan;
    expect(sameBase(p, p)).toBe(true);
    for (const x of [
      { league: "B" },
      { realm: "pc-garena" },
      { level: 81 },
      { base: "Greatsword" },
    ])
      expect(sameBase(p, { ...p, ...x })).toBe(false);
  });
});

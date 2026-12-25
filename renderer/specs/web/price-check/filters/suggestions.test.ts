import { beforeAll, describe, expect, it } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { outcomes } from "@/web/price-check/odds";
import {
  suggest,
  suggestionSearch,
  groupAsks,
  remember,
  recent,
} from "@/web/price-check/suggestions";
import type { PricingResult } from "@/web/price-check/trade/pathofexile-trade";
import source from "@/web/price-check/transmute-data.json?raw";
describe("Craft suggestions", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const item = () =>
    parseClipboard(`Item Class: Helmets
Rarity: Normal
Ancestral Tiara
--------
Energy Shield: 109
--------
Item Level: 82`)._unsafeUnwrap();
  const rows = outcomes("Helmets_int", 82, "Perfect").rows;
  it("shows distinct accessible targets on every endgame pool", () => {
    for (const key of Object.keys(JSON.parse(source).pools)) {
      for (const orb of ["Normal", "Greater", "Perfect"] as const) {
        const hits = suggest(key, outcomes(key, 82, orb).rows);
        expect(hits.length, key).toBe(3);
        expect(new Set(hits.map((h) => h.id.split("-")[0])).size).toBe(3);
      }
    }
  });
  it("recommends the best available skill tier, not an inaccessible roll", () => {
    for (const level of [80, 81]) {
      const hits = suggest(
        "Two_Hand_Swords",
        outcomes("Two_Hand_Swords", level, "Perfect").rows,
      );
      expect(hits[0].label).toBe(
        "+" + (level === 80 ? 4 : 5) + " to Level of all Melee Skills",
      );
    }
    expect(
      suggest("Boots_int", outcomes("Boots_int", 82, "Perfect").rows)[0].label,
    ).toContain("Movement Speed");
  });
  it("requests minions and both pure ES tiers in one count search", () => {
    const hits = suggest("Helmets_int", rows);
    const query = suggestionSearch("Ancestral Tiara", 82, item(), hits)!;
    expect(query.body.query.stats).toEqual([
      {
        type: "count",
        value: { min: 1 },
        filters: [
          { id: "explicit.stat_2162097452", value: { min: 2, max: 2 } },
          { id: "explicit.stat_4015621042", value: { min: 92, max: 100 } },
          { id: "explicit.stat_4052037485", value: { min: 61, max: 73 } },
        ],
      },
    ]);
    const groups = groupAsks(
      query.targets,
      [
        { cleanLines: 1, explicitHash: "stat_2162097452" },
        { cleanLines: 1, explicitHash: "explicit.stat_4015621042" },
        { cleanLines: 1, explicitText: "+69 to maximum Energy Shield" },
        { cleanLines: 1, explicitText: "+1 to Level of all Minion Skills" },
        { cleanLines: 2, explicitHash: "stat_2162097452" },
        { cleanLines: 1, explicitHash: "explicit.stat_12345" },
      ] as PricingResult[],
      item(),
    );
    for (const r of hits) expect(groups.get(r.id)).toHaveLength(1);
  });
  it("ranks price times chance above static defaults", () => {
    const hits = suggest("Helmets_int", rows);
    const ranked = suggest("Helmets_int", rows, {
      [hits[0].id]: 200,
      [hits[1].id]: 100,
    });
    expect(ranked[0].id).toBe(hits[1].id);
  });
  it("expires samples after five minutes and isolates queries", () => {
    remember("one", { x: { median: 9, sellers: 4 } }, 1000);
    expect(recent("two", 1500)).toBeUndefined();
    expect(recent("one", 2000)?.prices.x.median).toBe(9);
    expect(recent("one", 301000)).toBeUndefined();
  });
});

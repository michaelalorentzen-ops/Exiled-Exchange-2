import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createTestCreateOptions } from "@specs/helper";
import { poolFor, outcomes, batchChance } from "@/web/price-check/odds";
import { setupTests } from "@specs/vitest.setup";

const sword = `Item Class: Two Hand Swords
Rarity: Normal
Greatsword
--------
Physical Damage: 81-190
Critical Hit Chance: 7.50%
Attacks per Second: 1.00
--------
Item Level: 80`;
describe("Transmute odds", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it("models a full tier and six independent attempts", () => {
    const item = parseClipboard(`Item Class: Helmets
Rarity: Normal
Ancestral Tiara
--------
Energy Shield: 109
--------
Item Level: 82`)._unsafeUnwrap();
    expect(poolFor(item)).toBe("Helmets_int");
    const { rows } = outcomes(poolFor(item)!, 82, "Perfect");
    expect(rows.find((r) => r.label.includes("Minion Skills"))).toMatchObject({
      side: "S",
      tier: 1,
      p: 250 / 20750,
    });
    expect(rows.reduce((sum, r) => sum + r.p, 0)).toBeCloseTo(1);
    expect(batchChance(250 / 20750, 6)).toBeCloseTo(0.07015, 3);
    expect(poolFor({ ...item, isFractured: true })).toBeUndefined();
  });
  it("switches from +4 to +5 on a perfect sword at level 81", () => {
    const key = poolFor(parseClipboard(sword)._unsafeUnwrap())!;
    expect(key).toBe("Two_Hand_Swords");
    for (const level of [80, 81]) {
      const { estimated, rows } = outcomes(key, level, "Perfect");
      expect(estimated).toBe(true);
      expect(
        rows.filter((r) => r.label.includes("Melee Skills")).map((r) => r.p),
      ).toEqual([level === 80 ? 250 / 16200 : 100 / 16430]);
    }
  });
  it("filters tiers per orb", () => {
    const counts = (["Normal", "Greater", "Perfect"] as const).map(
      (o) => outcomes("Helmets_int", 82, o).rows.length,
    );
    expect(counts[0]).toBeGreaterThan(counts[1]);
    expect(counts[1]).toBeGreaterThan(counts[2]);
    expect(outcomes("unknown", 80, "Perfect").rows).toEqual([]);
  });
});

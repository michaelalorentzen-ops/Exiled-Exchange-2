import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { ItemRarity, parseClipboard } from "@/parser";
import {
  createPresets,
  supportsCraftCheck,
} from "@/web/price-check/filters/create-presets";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import { createTestCreateOptions } from "@specs/helper";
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
const blue =
  sword.replace("Normal\nGreatsword", "Magic\nGreatsword of Battle") +
  `
--------
{ Suffix Modifier "of Battle" (Tier: 2) — Attack }
+4 to Level of all Melee Skills`;

describe("Crafting Mode", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  const opts = { ...createTestCreateOptions(), craftCheck: true };
  it.each([
    [sword, "normal"],
    [blue, "magic"],
  ])("builds a base query for %s", (raw, rarity) => {
    const item = parseClipboard(raw)._unsafeUnwrap();
    const preset = createPresets(item, opts).presets[0];
    const { query } = createTradeRequest(preset.filters, preset.stats, item);
    expect(query).toMatchObject({
      type: "Greatsword",
      filters: {
        type_filters: {
          filters: { rarity: { option: rarity }, ilvl: { min: 80 } },
        },
        misc_filters: { filters: { corrupted: { option: "false" } } },
      },
    });
    if (rarity === "magic") {
      expect(query.stats[0].filters).toEqual([
        expect.objectContaining({ value: expect.objectContaining({ min: 4 }) }),
      ]);
    } else expect(query.stats[0].filters).toHaveLength(0);
  });
  it("preserves ordinary checks and rejects ineligible items", () => {
    const item = parseClipboard(blue)._unsafeUnwrap();
    expect(createPresets(item, createTestCreateOptions()).active).toBe(
      "filters.preset_pseudo",
    );
    expect(supportsCraftCheck({ ...item, isMirrored: true })).toBe(false);
    expect(supportsCraftCheck({ ...item, isUnidentified: true })).toBe(false);
    expect(supportsCraftCheck({ ...item, rarity: ItemRarity.Rare })).toBe(
      false,
    );
  });
});

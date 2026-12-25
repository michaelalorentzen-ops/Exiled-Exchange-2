import { byUniqueName, summarize } from "@/web/price-check/trade/history";
import type { PricingResult } from "@/web/price-check/trade/pathofexile-trade";
import { beforeAll, describe, expect, it } from "vitest";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { createTradeRequest } from "@/web/price-check/trade/pathofexile-trade";
import { createTestCreateOptions } from "@specs/helper";
import { setupTests } from "@specs/vitest.setup";

const shield = `Item Class: Tower Shields
Rarity: Unique
Chernobog's Pillar
Blacksteel Tower Shield
--------
Block chance: 26%
Armour: 413 (augmented)
--------
Requires: Level 61, 86 Str
--------
Item Level: 80
--------
Grants Skill: Raise Shield
--------
{ Unique Modifier — Armour }
115(100-150)% increased Armour
{ Unique Modifier }
Gain 1% of damage as Fire damage per 1% Chance to Block
{ Unique Modifier — Elemental, Fire, Resistance }
+40(30-40)% to Fire Resistance
{ Unique Modifier — Chaos, Resistance }
+26(23-29)% to Chaos Resistance
{ Unique Modifier }
+198(150-200) to Stun Threshold
--------
Fire dances with those who doubt
Licks the skin and flesh from the fearful
Where there is no fear
There is no flame`;
describe("Unique shield", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it("checks the search", () => {
    const item = parseClipboard(shield)._unsafeUnwrap();
    const x = createPresets(item, {
      ...createTestCreateOptions(),
      listingType: "securable",
      craftCheck: true,
    });
    const p = x.presets.find((y) => y.id === x.active)!;
    const exact = createTradeRequest(p.filters, p.stats, item);
    expect(exact.query.name).toBe("Chernobog's Pillar");
    expect(exact.query.type).toBe("Blacksteel Tower Shield");
    expect(p.stats.filter((s) => !s.disabled)).toHaveLength(0);
    const broad = byUniqueName(exact);
    expect(broad.query).toEqual({
      name: "Chernobog's Pillar",
      status: { option: "available" },
      filters: {},
      stats: [{ type: "and", filters: [] }],
    });
    expect(exact.query.status.option).toBe("securable");
  });
  it("separates currencies and uses one minimum asking price per seller", () => {
    const row = (
      accountName: string,
      priceAmount: number,
      priceCurrency = "exalted",
    ) => ({ accountName, priceAmount, priceCurrency }) as PricingResult;
    expect(
      summarize([
        row("A", 20),
        row("A", 3),
        row("B", 5),
        row("C", 1, "divine"),
        { ...row("D", 1), isMine: true },
        { ...row("E", 1), gone: true },
        row("F", 0),
      ]),
    ).toEqual([
      { currency: "exalted", sellers: 2, low: 3, median: 4 },
      { currency: "divine", sellers: 1, low: 1, median: 1 },
    ]);
    expect(summarize([])).toEqual([]);
  });
});

describe("Ancestral Tiara", () => {
  beforeAll(async () => {
    setupTests();
    await init("en");
  });
  it.each([80, 81, 82])(
    "compares clean and rolled helmets at ilvl %i",
    (level) => {
      for (const magic of [false, true]) {
        const raw =
          `Item Class: Helmets
Rarity: ${magic ? "Magic" : "Normal"}
${magic ? "Unassailable " : ""}Ancestral Tiara
--------
Energy Shield: ${magic ? "218 (augmented)" : "109"}
--------
Item Level: ${level}` +
          (magic
            ? `
--------
{ Prefix Modifier "Unassailable" (Tier: 1) — Defences }
100(92-100)% increased Energy Shield`
            : "");
        const item = parseClipboard(raw)._unsafeUnwrap();
        const p = createPresets(item, {
          ...createTestCreateOptions(),
          craftCheck: true,
        }).presets[0];
        const { query } = createTradeRequest(p.filters, p.stats, item);
        expect(query).toMatchObject({
          type: "Ancestral Tiara",
          filters: {
            type_filters: {
              filters: {
                rarity: { option: magic ? "magic" : "normal" },
                ilvl: { min: level },
              },
            },
          },
        });
        if (magic)
          expect(query.stats[0].filters).toEqual([
            expect.objectContaining({
              value: expect.objectContaining({ min: 100 }),
            }),
          ]);
      }
    },
  );
});

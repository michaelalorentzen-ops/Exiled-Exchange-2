import { STAT_BY_REF_V2 } from "@/assets/data";
import { ItemRarity, type ParsedItem } from "@/parser";
import { ModifierType } from "@/parser/modifiers";
import { _resolveTranslation } from "@/parser/stat-translations";
import type {
  PricingResult,
  createTradeRequest,
} from "./trade/pathofexile-trade";
import { summarize } from "./trade/history";
import type { Orb, outcomes } from "./odds";

export type Roll = ReturnType<typeof outcomes>["rows"][number];
export type Inputs = Record<string, number | "" | undefined>;
export type Plan = {
  league: string;
  realm: string;
  base: string;
  level: number;
  orb: Orb;
  ids: string[];
  count: number;
  prices: Inputs;
  discount: number;
  at: number;
  net: number;
  coverage: number;
  labels: string[];
};
export function sameBase(
  a: Pick<Plan, "league" | "realm" | "base" | "level">,
  b: Plan,
) {
  return (
    a.league === b.league &&
    a.realm === b.realm &&
    a.base === b.base &&
    a.level === b.level
  );
}
export function amount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
export function project(
  rows: Roll[],
  prices: Inputs,
  count: number,
  discount: number,
) {
  const priced = rows.filter((r) => amount(prices[r.id]));
  const coverage = priced.reduce((s, r) => s + r.p, 0);
  const gross = priced.reduce((s, r) => s + r.p * Number(prices[r.id]), 0);
  const base = prices.base;
  const orb = prices.orb;
  if (
    !amount(base) ||
    !amount(orb) ||
    !amount(discount) ||
    discount > 100 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 9999 ||
    !coverage
  )
    return;
  const cost = base + orb;
  const proceeds = gross * (1 - discount / 100);
  const net = proceeds - cost;
  return {
    coverage,
    priced: priced.length,
    proceeds,
    cost,
    net,
    batch: net * count,
    budget: cost * count,
    breakEven: cost / coverage,
  };
}

// A numeric single-line modifier can be matched without inventing a trade ID.
// Multiple rolls, inverted values and option stats require manual appraisal.
export function matchTier(label: string, item: ParsedItem) {
  const pattern = /\+?(?:\((\d+(?:\.\d+)?)–(\d+(?:\.\d+)?)\)|(\d+(?:\.\d+)?))/g;
  const hits = [...label.matchAll(pattern)];
  if (hits.length !== 1) return;
  const [, lo, hi, single] = hits[0];
  const min = Number(lo ?? single);
  const max = Number(hi ?? single);
  const ref = label.replace(pattern, "#");
  const group = STAT_BY_REF_V2(ref);
  if (!group) return;
  const stat =
    "stats" in group
      ? _resolveTranslation(group, {
          matchStr: ref,
          modType: ModifierType.Explicit,
          itemCategory: item.category,
          itemRarity: ItemRarity.Magic,
          refName: item.info.refName,
          roll: min,
        })
      : group;
  const trade = stat?.trade;
  if (
    stat?.ref !== ref ||
    !trade ||
    trade.inverted ||
    trade.option ||
    trade.count ||
    trade.ids.explicit?.length !== 1
  )
    return;
  return { id: trade.ids.explicit[0], value: { min, max } };
}
type Body = ReturnType<typeof createTradeRequest>;
export function quoteRequest(
  type: Body["query"]["type"],
  level: number,
  item: ParsedItem,
  label?: string,
): Body {
  if (!type || !level) throw Error("Missing base or item level");
  const stat = label ? matchTier(label, item) : undefined;
  if (label && !stat)
    throw Error("No unambiguous stat. Enter a price manually.");
  return {
    sort: { price: "asc" },
    query: {
      type,
      status: { option: "available" },
      stats: [{ type: "and", filters: stat ? [stat] : [] }],
      filters: {
        type_filters: {
          filters: {
            rarity: { option: stat ? "magic" : "normal" },
            ilvl: { min: level },
          },
        },
        misc_filters: {
          filters: {
            corrupted: { option: "false" },
            mirrored: { option: "false" },
          },
        },
      },
    },
  };
}
export function quoteSummary(
  results: PricingResult[],
  magic: boolean,
  rate: (id: string) => number | undefined,
) {
  const clean = results.filter((r) => r.cleanLines === (magic ? 1 : 0));
  const converted = clean.flatMap((r) => {
    const id = r.originalCurrency ?? r.priceCurrency;
    const factor = id === "exalted" ? 1 : rate(id);
    return factor && factor > 0
      ? [
          {
            ...r,
            priceAmount: r.priceAmount * factor,
            priceCurrency: "exalted",
          },
        ]
      : [];
  });
  return {
    sample: summarize(converted)[0],
    clean: clean.length,
    total: results.length,
    skipped: clean.length - converted.length,
  };
}

import type { PricingResult, createTradeRequest } from "./pathofexile-trade";

type RequestBody = ReturnType<typeof createTradeRequest>;
type Summary = {
  currency: string;
  low: number;
  median: number;
  sellers: number;
};
export type Snapshot = { at: number; rows: Summary[] };

export function byUniqueName(request: RequestBody): RequestBody {
  const name = request.query.name;
  if (!name) throw new Error("No unique name");
  return {
    ...request,
    query: {
      name: typeof name === "string" ? name : name.option,
      status: { option: "available" },
      filters: {},
      stats: [{ type: "and", filters: [] }],
    },
  };
}

export function summarize(listings: PricingResult[]): Summary[] {
  const groups = new Map<string, Map<string, number>>();
  for (const {
    priceAmount: amount,
    priceCurrency: currency,
    accountName,
    gone,
    isMine,
  } of listings) {
    if (
      gone ||
      isMine ||
      !accountName ||
      !currency ||
      currency === "no price" ||
      !Number.isFinite(amount) ||
      amount <= 0
    )
      continue;
    const sellers = groups.get(currency) ?? new Map<string, number>();
    sellers.set(
      accountName,
      Math.min(amount, sellers.get(accountName) ?? Infinity),
    );
    groups.set(currency, sellers);
  }
  return [...groups]
    .map(([currency, map]) => {
      const prices = [...map.values()].sort((a, b) => a - b);
      const end = Math.min(5, prices.length) - 1;
      return {
        currency,
        sellers: prices.length,
        low: prices[0],
        median: (prices[Math.floor(end / 2)] + prices[Math.ceil(end / 2)]) / 2,
      };
    })
    .sort((a, b) => b.sellers - a.sellers);
}

export async function localPrices(
  key: string,
  rows?: Summary[],
): Promise<Snapshot[]> {
  const res = await fetch("/craft-history", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, rows }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error("History unavailable");
  return res.json();
}

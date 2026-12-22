import { MAX_DEVIATION_PCT } from "../lib/market";
import type { RouteQuote } from "../lib/onpar";

export type Quote = NonNullable<RouteQuote["quote"]>;

export const units = (v: bigint) => Number(v) / 1e7;
/** What the payer is asked for, rounded up to the cent so it's never understated. */
export const asked = (v: bigint) => Number((v + 99_999n) / 100_000n) / 100;
export const pct = (bps: bigint) => Number(bps) / 100;

/** Deviations past +2.5% don't fit the scale: the axis breaks and they sit at its end. */
export const BREAK = 2.5;
const FLOOR = -1.5;

/** Where a deviation (in %) sits on the scale, as a % of its width. */
export function place(dev: number) {
  if (dev > BREAK) return 94;
  const d = Math.max(FLOOR, dev);
  return 6 + ((d - FLOOR) / (BREAK - FLOOR)) * 78;
}
export const PAR = place(0);
export const LIMIT = place(MAX_DEVIATION_PCT);

/** "+0.43%" for small gaps, "11× market" once a quote is at least double the market price. */
export function overBy(q: Quote) {
  const ratio = units(q.amount_in) / units(q.fair_in);
  if (ratio >= 2) return `${Math.round(ratio).toLocaleString("en-US")}× market`;
  return `+${pct(q.deviation_bps).toFixed(2)}%`;
}

/** The same gap in words: "15.07% over market", or "11× market" once it's at least double. */
export function overMarket(q: Quote) {
  const by = overBy(q);
  return by.startsWith("+") ? `${by.slice(1)} over market` : by;
}

export function signed(bps: bigint) {
  const n = pct(bps);
  if (n === 0) return "0.00%";
  return `${n > 0 ? "+" : "−"}${Math.abs(n).toFixed(2)}%`;
}

/** How much more than market a quote charges, in base units of the merchant's currency. */
export const overpaid = (q: Quote, amountOut: bigint) => ((q.amount_in - q.fair_in) * amountOut) / q.fair_in;

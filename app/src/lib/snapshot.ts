import { COMPARED_AMOUNT, deviationBps, withinGuard, type Check } from "./market";
import { SNAPSHOT } from "./snapshot.data";
import type { MainnetSymbol } from "../mainnet";

export const SNAPSHOT_AT = new Date(SNAPSHOT.takenAt);

/** The recorded check for a compared payment, judged exactly as a live one would be. */
export function snapshotCheck(out: MainnetSymbol, pay: MainnetSymbol, amountOut: bigint): Check | null {
  const c = SNAPSHOT.checks.find((x) => x.out === out && x.pay === pay);
  if (!c || amountOut !== COMPARED_AMOUNT) return null;
  const fair = BigInt(c.fair);
  return {
    fair,
    oldestPriceAt: c.oldestPriceAt,
    stale: false,
    routes: c.routes.map((r) => {
      const route = { venue: r.venue, venueName: r.label, label: r.label };
      if (r.amountIn === null) return route;
      const amountIn = BigInt(r.amountIn);
      const quote = {
        amount_in: amountIn,
        fair_in: fair,
        deviation_bps: deviationBps(amountIn, fair),
        oldest_price_at: BigInt(c.oldestPriceAt),
        within_guard: withinGuard(amountIn, fair),
      };
      return { ...route, quote };
    }),
  };
}

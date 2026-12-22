import { useEffect, useState } from "react";
import { toUnits } from "../lib/amount";
import { checkRoutes, marketServer, type Check } from "../lib/market";
import { SNAPSHOT_AT, snapshotCheck } from "../lib/snapshot";
import type { MainnetSymbol } from "../config/mainnet";

const REFRESH_MS = 30_000;
const server = marketServer();

type Query = { out: MainnetSymbol; pay: MainnetSymbol; units: bigint };
export type RouteCheck = { check: Check; at: Date; snapshot: boolean };

const keyOf = (q: Query) => `${q.units}:${q.out}:${q.pay}`;

function parse(amount: string, out: MainnetSymbol, pay: MainnetSymbol): Query | null {
  let units: bigint | null = null;
  try {
    units = toUnits(amount || "0", 7);
  } catch {
    units = null;
  }
  return units && units > 0n ? { out, pay, units } : null;
}

// The recorded quotes for a query, if it's one that was recorded.
function recorded(q: Query | null) {
  const check = q && snapshotCheck(q.out, q.pay, q.units);
  return check ? { key: keyOf(q), check, at: SNAPSHOT_AT, snapshot: true } : null;
}

/**
 * Real mainnet quotes for "the merchant receives `amount` of `out`, paid with `pay`", re-checked
 * every 30 s. Typing is debounced. A recorded snapshot shows at once while live prices load, and
 * stands in when they can't be reached.
 */
export function useRouteCheck(amount: string, out: MainnetSymbol, pay: MainnetSymbol) {
  const [query, setQuery] = useState(() => parse(amount, out, pay));
  const [result, setResult] = useState<(RouteCheck & { key: string }) | null>(() => recorded(query));
  const [failed, setFailed] = useState(false);

  // Typing is debounced; an unchanged query keeps its object, so nothing is fetched twice.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = parse(amount, out, pay);
      setQuery((q) => (q && next && keyOf(q) === keyOf(next) ? q : next));
    }, 450);
    return () => clearTimeout(t);
  }, [amount, out, pay]);

  useEffect(() => {
    if (!query) return;
    let live = true;
    const key = keyOf(query);
    const run = () =>
      checkRoutes(server, query.out, query.pay, query.units).then(
        (check) => {
          if (!live) return;
          setResult({ key, check, at: new Date(), snapshot: false });
          setFailed(false);
        },
        (e) => {
          console.error(e);
          if (!live) return;
          setFailed(true);
          setResult((r) => (r?.key === key ? r : recorded(query)));
        },
      );
    run();
    const timer = setInterval(run, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [query]);

  const current = query && result?.key === keyOf(query) ? result : null;
  // `latest` is the last answer for any query, for showing (dimmed) while a new one loads.
  return { current, latest: result, failed, pending: !!query && !current && !failed, empty: !query };
}

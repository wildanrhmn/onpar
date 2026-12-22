import { useEffect, useRef, useState } from "react";
import { toUnits } from "../lib/amount";
import { checkRoutes, marketServer, type Check } from "../lib/market";
import { SNAPSHOT_AT, snapshotCheck } from "../lib/snapshot";
import type { MainnetSymbol } from "../config/mainnet";

const REFRESH_MS = 30_000;
const server = marketServer();

type Query = { out: MainnetSymbol; pay: MainnetSymbol; units: bigint };
export type RouteCheck = { check: Check; at: Date; snapshot: boolean };

const keyOf = (q: Query) => `${q.units}:${q.out}:${q.pay}`;

/**
 * Real mainnet quotes for "the merchant receives `amount` of `out`, paid with `pay`", re-checked
 * every 30 s. Typing is debounced; a dated snapshot stands in when live prices can't be reached.
 */
export function useRouteCheck(amount: string, out: MainnetSymbol, pay: MainnetSymbol) {
  const [query, setQuery] = useState<Query | null>(null);
  const [result, setResult] = useState<(RouteCheck & { key: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  const typed = useRef(false);

  useEffect(() => {
    let units: bigint | null = null;
    try {
      units = toUnits(amount || "0", 7);
    } catch {
      units = null;
    }
    const next = units && units > 0n ? { out, pay, units } : null;
    const t = setTimeout(() => setQuery(next), typed.current ? 450 : 0);
    typed.current = true;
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
          setResult((r) => {
            if (r?.key === key) return r;
            const check = snapshotCheck(query.out, query.pay, query.units);
            return check ? { key, check, at: SNAPSHOT_AT, snapshot: true } : null;
          });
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
  return { current, failed, pending: !!query && !current && !failed, empty: !query };
}

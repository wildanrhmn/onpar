import { useEffect, useState } from "react";
import { checkRoutes, COMPARED_AMOUNT, COMPARED_PAIRS, marketServer, type Check } from "../lib/market";
import { SNAPSHOT_AT, snapshotCheck } from "../lib/snapshot";

const server = marketServer();

export type Comparison = { checks: Check[]; at: Date; snapshot: boolean };

/**
 * Every compared payment, checked against mainnet once `active` turns true and again on `run()`.
 * If live prices can't be reached the recorded snapshot is shown instead, with its date.
 */
export function useComparison(active: boolean) {
  const [request, setRequest] = useState(0);
  const [answered, setAnswered] = useState(-1);
  const [result, setResult] = useState<Comparison | null>(null);

  useEffect(() => {
    if (!active) return;
    let live = true;
    Promise.all(COMPARED_PAIRS.map(({ out, pay }) => checkRoutes(server, out, pay, COMPARED_AMOUNT))).then(
      (checks) => {
        if (!live) return;
        setResult({ checks, at: new Date(), snapshot: false });
        setAnswered(request);
      },
      (e) => {
        console.error(e);
        if (!live) return;
        const checks = COMPARED_PAIRS.map(({ out, pay }) => snapshotCheck(out, pay, COMPARED_AMOUNT)!);
        setResult((r) => (r && !r.snapshot ? r : { checks, at: SNAPSHOT_AT, snapshot: true }));
        setAnswered(request);
      },
    );
    return () => {
      live = false;
    };
  }, [active, request]);

  return { result, running: active && answered !== request, run: () => setRequest((n) => n + 1) };
}

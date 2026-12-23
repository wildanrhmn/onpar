import { useEffect, useState } from "react";
import type { MainnetSymbol } from "../config/mainnet";
import { COMPARED_AMOUNT, fairIn, marketServer, usdPrice } from "../lib/market";
import { SNAPSHOT_AT, snapshotCheck } from "../lib/snapshot";

const SYMBOLS = ["USDC", "EURC", "XLM"] as const satisfies readonly MainnetSymbol[];

/** How much of `pay` is fair for `amount` of `out`; null when the pair isn't priced. */
export type FairOf = (out: string, pay: string, amount: bigint) => bigint | null;
export type FairRates = { fair: FairOf; at: Date; snapshot: boolean };

const isSymbol = (s: string): s is MainnetSymbol => (SYMBOLS as readonly string[]).includes(s);

/** Today's market prices from the oracle; if they can't be reached, the recorded snapshot. */
export function useFairRates() {
  const [rates, setRates] = useState<FairRates | null>(null);

  useEffect(() => {
    let live = true;
    const server = marketServer();
    Promise.all(SYMBOLS.map((sym) => usdPrice(server, sym))).then(
      (prices) => {
        const usd = Object.fromEntries(SYMBOLS.map((sym, i) => [sym, prices[i].price]));
        const fair: FairOf = (out, pay, amount) => (isSymbol(out) && isSymbol(pay) ? (out === pay ? amount : fairIn(amount, usd[out], usd[pay])) : null);
        if (live) setRates({ fair, at: new Date(), snapshot: false });
      },
      (e) => {
        console.error(e);
        const fair: FairOf = (out, pay, amount) => {
          if (out === pay) return amount;
          const c = isSymbol(out) && isSymbol(pay) ? snapshotCheck(out, pay, COMPARED_AMOUNT) : null;
          return c ? (c.fair * amount + COMPARED_AMOUNT - 1n) / COMPARED_AMOUNT : null;
        };
        if (live) setRates({ fair, at: SNAPSHOT_AT, snapshot: true });
      },
    );
    return () => {
      live = false;
    };
  }, []);

  return rates;
}

import { useEffect, useState } from "react";
import { friendly } from "../lib/messages";
import { quoteRoutes, type RouteQuote } from "../lib/onpar";

export const REQUOTE_MS = 20_000;

export type Quotes = { token: string; routes: RouteQuote[] };

/**
 * Every route that pays invoice `id` (issued in `invoiceToken`) with `tokenIn`, re-quoted every
 * 20 s while `active`. A failed refresh keeps the last quotes and says why.
 */
export function useQuotes(id: bigint | null, invoiceToken: string | null, tokenIn: string, active: boolean) {
  const [quotes, setQuotes] = useState<Quotes | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id === null || !invoiceToken || !active) return;
    let live = true;
    const run = () =>
      quoteRoutes(id, invoiceToken, tokenIn).then(
        (routes) => {
          if (!live) return;
          setQuotes({ token: tokenIn, routes });
          setError(null);
        },
        (e) => {
          console.error(e);
          if (live) setError(friendly(e, "Routes couldn't be priced just now. Retrying."));
        },
      );
    run();
    const timer = setInterval(run, REQUOTE_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, invoiceToken, tokenIn, active]);

  return { quotes: quotes?.token === tokenIn ? quotes : null, error };
}

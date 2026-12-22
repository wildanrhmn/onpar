import NumberFlow from "@number-flow/react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { TokenSelect } from "../components/TokenSelect";
import type { Token } from "../config/testnet";
import { MAX_DEVIATION_PCT } from "../lib/market";
import { gsap, reduceMotion } from "../effects/motion";
import { bestRoute, type RouteQuote } from "../lib/onpar";
import { useRouteCheck } from "../hooks/useRouteCheck";
import { MAINNET, type MainnetSymbol } from "../config/mainnet";
import { ParScale } from "./ParScale";
import { asked, overBy, signed } from "./scale";
import s from "./ParCheck.module.css";

// Mainnet tokens in the shape TokenSelect takes; the landing only reads prices, so no classic asset is needed.
const MAINNET_TOKENS: Token[] = Object.entries(MAINNET.tokens).map(([symbol, t]) => ({ symbol, ...t, classic: null }));
const SETTLE = MAINNET_TOKENS.filter((t) => t.symbol !== "XLM");
const bySymbol = (sym: string) => MAINNET_TOKENS.find((t) => t.symbol === sym)!;
const symbolOf = (contract: string) => MAINNET_TOKENS.find((t) => t.contract === contract)!.symbol as MainnetSymbol;

const TWO_DP = { minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;
const utc = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
// "1000.5" shows as "1,000.5"; what's kept is the plain number.
const grouped = (v: string) => {
  const [whole, frac] = v.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (frac !== undefined ? `.${frac}` : "");
};

/** The hero's working check: real mainnet quotes, each placed against the market price. */
export function ParCheck() {
  const [amount, setAmount] = useState("1000");
  const [out, setOut] = useState<MainnetSymbol>("USDC");
  const [pay, setPay] = useState<MainnetSymbol>("XLM");
  const [hover, setHover] = useState<string | null>(null);
  const { current, latest, failed, pending, empty } = useRouteCheck(amount, out, pay);
  // While a new amount or currency loads, the last answer stays up, dimmed.
  const view = current ?? (pending ? latest : null);

  const routes = useMemo(() => {
    const all = view?.check.routes ?? [];
    const rank = (r: RouteQuote) => (r.quote ? (r.quote.within_guard ? 0 : 1) : 2);
    return [...all].sort((a, b) => rank(a) - rank(b) || Number((a.quote?.amount_in ?? 0n) - (b.quote?.amount_in ?? 0n)));
  }, [view]);
  const best = bestRoute(routes);
  const quoted = routes.some((r) => r.quote);

  let status: string;
  if (empty) status = "Enter an amount";
  else if (pending) status = "Checking…";
  else if (current?.snapshot) status = `Recorded ${utc(current.at)} UTC`;
  else if (current) status = `Live · ${current.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  else status = failed ? "Prices unavailable" : "Checking…";

  return (
    <div className={s.card} data-hero="card" data-pending={(pending && !!view) || undefined}>
      <div className={s.leg}>
        <label className={s.label} htmlFor="par-amount">
          Merchant receives
        </label>
        <div className={s.legRow}>
          <span className={s.field}>
            <input
              id="par-amount"
              className={s.amount}
              inputMode="decimal"
              autoComplete="off"
              maxLength={15}
              value={grouped(amount)}
              placeholder="0"
              onChange={(e) => setAmount(e.target.value.replace(/,/g, "").replace(/[^\d.]/g, ""))}
            />
          </span>
          <TokenSelect
            value={bySymbol(out).contract}
            tokens={SETTLE}
            balances={null}
            label="Receive in"
            onChange={(c) => {
              const next = symbolOf(c);
              setOut(next);
              if (next === pay) setPay(next === "USDC" ? "EURC" : "USDC");
            }}
          />
        </div>
      </div>

      <div className={s.leg}>
        <span className={s.label}>Customer pays</span>
        <div className={s.legRow}>
          <span className={s.answer} data-state={!view ? "wait" : best ? "fair" : "none"}>
            {best ? (
              <NumberFlow value={asked(best.quote!.amount_in)} format={TWO_DP} />
            ) : view ? (
              quoted ? "No fair route" : "No route"
            ) : (
              "—"
            )}
          </span>
          <TokenSelect value={bySymbol(pay).contract} tokens={MAINNET_TOKENS.filter((t) => t.symbol !== out)} balances={null} onChange={(c) => setPay(symbolOf(c))} />
        </div>
        <p className={s.sub}>
          {best
            ? `Through ${best.label.split(" ")[0]}, ${signed(best.quote!.deviation_bps)} against the market.`
            : view
              ? quoted
                ? `Every quote is more than ${MAX_DEVIATION_PCT}% over the market, so this payment can't go through.`
                : "No exchange can fill this size right now."
              : empty
                ? "Enter what the merchant should receive."
                : failed
                  ? "Live prices couldn't be reached. They'll load on the next try."
                  : "Asking every exchange…"}
        </p>
      </div>

      <ParScale className={s.scale} routes={routes} hover={hover} ready={!!view} stale={!!view?.check.stale} />

      <ul className={s.list}>
        {routes.map((r) => (
          <Row key={r.venue} route={r} symbol={pay} best={r === best} onHover={setHover} />
        ))}
      </ul>

      <p className={s.foot}>
        <span className={s.status}>{status}</span>
        {view && (
          <span>
            Market <b><NumberFlow value={asked(view.check.fair)} format={TWO_DP} /> {pay}</b> · Reflector
          </span>
        )}
      </p>
    </div>
  );
}

function Row({ route, symbol, best, onHover }: { route: RouteQuote; symbol: string; best: boolean; onHover: (v: string | null) => void }) {
  const q = route.quote;
  const strike = useRef<HTMLElement>(null);
  const refused = !!q && !q.within_guard;
  const [name, ...rest] = route.label.split(" ");
  const kind = rest.join(" ").replace(/^./, (c) => c.toUpperCase());

  useLayoutEffect(() => {
    if (!refused || !strike.current || reduceMotion()) return;
    const t = gsap.fromTo(strike.current, { scaleX: 0 }, { scaleX: 1, duration: 0.7, delay: 0.5, ease: "power2.inOut" });
    return () => {
      t.kill();
    };
  }, [refused]);

  return (
    <li
      className={s.row}
      data-state={!q ? "none" : refused ? "refused" : "fair"}
      data-best={best || undefined}
      onPointerEnter={() => onHover(route.venue)}
      onPointerLeave={() => onHover(null)}
    >
      <span className={s.venue}>
        {name}
        {kind && <small> · {kind}</small>}
      </span>
      {q ? (
        <>
          <span className={s.asks}>
            <NumberFlow value={asked(q.amount_in)} format={TWO_DP} />
            {/* The currency is the one picked above; spelled out for screen readers. */}
            <span className={s.sr}> {symbol}</span>
            {refused && <i ref={strike} aria-hidden="true" />}
          </span>
          <span className={s.dev}>{refused ? overBy(q) : signed(q.deviation_bps)}</span>
          <span className={s.verdict}>
            {refused ? "Refused" : best ? "Used" : "Fair"}
          </span>
        </>
      ) : (
        <span className={s.none}>No liquidity at this size</span>
      )}
    </li>
  );
}

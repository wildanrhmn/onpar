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

/** The hero's working check: real mainnet quotes, each placed against the market price. */
export function ParCheck() {
  const [amount, setAmount] = useState("1000");
  const [out, setOut] = useState<MainnetSymbol>("USDC");
  const [pay, setPay] = useState<MainnetSymbol>("XLM");
  const [hover, setHover] = useState<string | null>(null);
  const { current, failed, empty } = useRouteCheck(amount, out, pay);

  const routes = useMemo(() => {
    const all = current?.check.routes ?? [];
    const rank = (r: RouteQuote) => (r.quote ? (r.quote.within_guard ? 0 : 1) : 2);
    return [...all].sort((a, b) => rank(a) - rank(b) || Number((a.quote?.amount_in ?? 0n) - (b.quote?.amount_in ?? 0n)));
  }, [current]);
  const best = bestRoute(routes);

  let status: string;
  if (empty) status = "Enter an amount";
  else if (current?.snapshot) status = `Prices from ${current.at.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;
  else if (current) status = `Live · ${current.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
  else status = failed ? "Prices unavailable" : "Checking";

  return (
    <div className={s.card} data-hero="card">
      <div className={s.ask}>
        <label className={s.label} htmlFor="par-amount">Merchant receives</label>
        <div className={s.askRow}>
          <input
            id="par-amount"
            className={s.amount}
            inputMode="decimal"
            autoComplete="off"
            maxLength={12}
            value={amount}
            placeholder="0"
            onChange={(e) => setAmount(e.target.value.replace(",", ".").replace(/[^\d.]/g, ""))}
          />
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
        <div className={s.payRow}>
          <span className={s.label}>Customer pays with</span>
          <TokenSelect value={bySymbol(pay).contract} tokens={MAINNET_TOKENS.filter((t) => t.symbol !== out)} balances={null} onChange={(c) => setPay(symbolOf(c))} />
        </div>
      </div>

      <ParScale className={s.scale} routes={routes} hover={hover} ready={!!current} stale={!!current?.check.stale} />

      <div className={s.routes}>
        <div className={s.routesHead}>
          <span>Every route, against the market</span>
          <span className={s.status} data-live={(current && !current.snapshot) || undefined}>{status}</span>
        </div>
        {current ? (
          <ul className={s.list}>
            {routes.map((r) => (
              <Row key={r.venue} route={r} symbol={pay} best={r === best} onHover={setHover} />
            ))}
          </ul>
        ) : failed && !empty ? (
          <p className={s.note}>Live prices couldn't be reached. They'll load on the next try.</p>
        ) : empty ? (
          <p className={s.note}>Enter what the merchant should receive.</p>
        ) : (
          <div className={s.skeleton} aria-hidden="true"><i /><i /><i /></div>
        )}
      </div>

      <p className={s.foot}>
        {current ? (
          <>
            Market price <b><NumberFlow value={asked(current.check.fair)} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} /> {pay}</b> from Reflector. A route more than {MAX_DEVIATION_PCT}% above it is refused.
          </>
        ) : (
          `Market price from Reflector. A route more than ${MAX_DEVIATION_PCT}% above it is refused.`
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
    <li className={s.row} data-state={!q ? "none" : refused ? "refused" : "fair"} onPointerEnter={() => onHover(route.venue)} onPointerLeave={() => onHover(null)}>
      <span className={s.venue}>
        <span>
          {name}
          {kind && <small>{kind}</small>}
        </span>
        {best && <em>Best</em>}
      </span>
      {q ? (
        <>
          <span className={s.asks}>
            <span className={s.struck}>
              <NumberFlow value={asked(q.amount_in)} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} /> {symbol}
              {refused && <i ref={strike} aria-hidden="true" />}
            </span>
          </span>
          <span className={s.dev}>{refused ? overBy(q) : signed(q.deviation_bps)}</span>
          <span className={s.verdict}>{refused ? "Refused" : "Passes"}</span>
        </>
      ) : (
        <span className={s.none}>No liquidity at this size</span>
      )}
    </li>
  );
}

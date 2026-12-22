import { useLayoutEffect, useRef } from "react";
import type { Token } from "../config/testnet";
import { money, overFair, signedPercent } from "../lib/format";
import { gsap, reduceMotion } from "../effects/motion";
import type { RouteQuote } from "../lib/onpar";
import s from "./RouteList.module.css";

type Props = {
  routes: RouteQuote[];
  token: Token;
  selected: RouteQuote | undefined;
  best: RouteQuote | undefined;
  onSelect: (r: RouteQuote) => void;
  disabled?: boolean;
};

const keyOf = (r: RouteQuote) => r.venue ?? "direct";

/** Every way to pay, cheapest fair route first. Refused routes stay visible, struck out. */
export function RouteList({ routes, token, selected, best, onSelect, disabled }: Props) {
  const rank = (r: RouteQuote) => (r === best ? 0 : r.quote?.within_guard ? 1 : r.quote ? 2 : 3);
  const sorted = [...routes].sort((a, b) => rank(a) - rank(b));

  return (
    <ul className={s.list} aria-label="Routes">
      {sorted.map((r) => {
        const q = r.quote;
        const key = keyOf(r);
        if (!q) {
          return (
            <li key={key} className={s.row} data-state="none">
              <span className={s.name}>{r.label}</span>
              <span className={s.side}>No liquidity right now</span>
            </li>
          );
        }
        const amount = money(q.amount_in, token.decimals, { min: 4, roundUp: true });
        if (!q.within_guard) {
          return (
            <li key={key} className={s.row} data-state="refused">
              <span className={s.name}>{r.label}</span>
              <span className={s.amount}>
                <Struck text={`${amount} ${token.symbol}`} />
              </span>
              <Refused detail={overFair(q.amount_in, q.fair_in)} />
            </li>
          );
        }
        const on = selected && keyOf(selected) === key;
        return (
          <li key={key}>
            <button
              type="button"
              className={s.row}
              data-state="fair"
              aria-pressed={!!on}
              disabled={disabled}
              onClick={() => onSelect(r)}
            >
              <span className={s.name}>
                {r.label}
                {r === best && routes.length > 1 && <em>Best</em>}
              </span>
              <span className={s.amount}>{amount} {token.symbol}</span>
              <span className={s.side}>{r.venue ? `${signedPercent(q.deviation_bps)} vs fair` : "No exchange"}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Struck({ text }: { text: string }) {
  const line = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!line.current || reduceMotion()) return;
    const t = gsap.fromTo(line.current, { scaleX: 0 }, { scaleX: 1, duration: 0.6, delay: 0.25, ease: "power2.inOut" });
    return () => {
      t.kill();
    };
  }, []);
  return (
    <span className={s.struck}>
      {text}
      <i ref={line} aria-hidden="true" />
    </span>
  );
}

function Refused({ detail }: { detail: string }) {
  const word = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!word.current || reduceMotion()) return;
    const t = gsap.fromTo(
      word.current,
      { scrambleText: { text: "        ", chars: "▓▒░" } },
      { duration: 0.9, delay: 0.3, scrambleText: { text: "Refused", chars: "▓▒░", revealDelay: 0.2, speed: 0.5 } },
    );
    return () => {
      t.kill();
    };
  }, []);
  return (
    <span className={s.refused}>
      <b ref={word}>Refused</b>
      <small>{detail}</small>
    </span>
  );
}

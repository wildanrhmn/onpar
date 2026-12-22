import { useLayoutEffect, useRef } from "react";
import { withBuffer } from "../lib/amount";
import { COMPARED_AMOUNT, MAX_DEVIATION_BPS, MAX_DEVIATION_PCT, MAX_PRICE_AGE } from "../lib/market";
import { SLIPPAGE_BPS } from "../lib/onpar";
import { snapshotCheck } from "../lib/snapshot";
import { gsap, reduceMotion } from "../effects/motion";
import { TokenIcon } from "../ui/TokenChip";
import { ParScale } from "./ParScale";
import { asked, overMarket } from "./scale";
import p from "./panel.module.css";
import s from "./Answers.module.css";

// The worked example used across the page: 1,000 EURC paid with USDC, at the 22 Dec prices.
const check = snapshotCheck("EURC", "USDC", COMPARED_AMOUNT)!;
const aquarius = check.routes.find((r) => r.label === "Aquarius concentrated")!;
const soroswap = check.routes.find((r) => r.label === "Soroswap")!;
const spent = aquarius.quote!.amount_in;
const ceiling = withBuffer(spent, SLIPPAGE_BPS);
const limit = (check.fair * (10_000n + MAX_DEVIATION_BPS)) / 10_000n;
const usd = (v: bigint) => asked(v).toLocaleString("en-US", { minimumFractionDigits: 2 });
// Where the ceiling sits between the quote (8%) and the limit (92%) on the ruler.
const mid = `${8 + (84 * Number(ceiling - spent)) / Number(limit - spent)}%`;
const back = (Number(ceiling - spent) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Caps written into the contract (GUARD_DEVIATION_CAP_BPS, GUARD_PRICE_AGE_CAP).
const CAP_PCT = 20;
const CAP_AGE_MIN = 60;
const CEILING = `${Number(SLIPPAGE_BPS) / 100}%`;

type QA = { area: string; q: string; a: string; show: () => React.ReactNode };

const QAS: QA[] = [
  {
    area: "cost",
    q: "What does it cost?",
    a: "Onpar takes nothing. The customer pays Stellar's network fee, and the exchange's fee is already in the quote.",
    show: () => (
      <div className={s.cost}>
        <span className={s.zero}>0.00</span>
        <span>Onpar's cut, on every payment</span>
      </div>
    ),
  },
  {
    area: "hold",
    q: "Does Onpar ever hold the money?",
    a: "No. Each payment settles in one transaction. Whatever the exchange didn't need goes straight back.",
    show: () => (
      <ol className={s.flow}>
        <li data-step>
          <span>Customer signs at most</span>
          <b>{usd(ceiling)} USDC</b>
        </li>
        <li data-step>
          <span>Exchange uses</span>
          <b>{usd(spent)} USDC</b>
        </li>
        <li data-step data-good>
          <span>Merchant receives</span>
          <b>1,000.00 EURC</b>
        </li>
        <li data-step>
          <span>Back to the customer</span>
          <b>{back} USDC</b>
        </li>
      </ol>
    ),
  },
  {
    area: "fair",
    q: "What if no route is fair?",
    a: "Then that route can't be used. The customer can pay in the invoice's own currency, or try later.",
    show: () => (
      <div className={s.stack}>
        <div className={s.option}>
          <TokenIcon symbol="EURC" size={22} />
          Pay 1,000.00 EURC directly
        </div>
        <div className={s.option} data-quiet>
          Try again when the market settles
        </div>
      </div>
    ),
  },
  {
    area: "pool",
    q: "Why would an exchange ask 15% more?",
    a: "A small pool can't take a large payment without moving its own price. The quote is real, just a bad deal, so Onpar won't use it.",
    show: () => (
      <div className={s.stack}>
        <span className={s.over}>Soroswap, {overMarket(soroswap.quote!)}</span>
        <ParScale className={s.scale} routes={[aquarius, soroswap]} ready />
      </div>
    ),
  },
  {
    area: "price",
    q: "What if the price moves while paying?",
    a: `The customer signs a ceiling of the quote plus ${CEILING}. Past that, or past the ${MAX_DEVIATION_PCT}% limit, nothing moves.`,
    show: () => (
      <div className={s.ruler}>
        <div className={s.rule} style={{ "--mid": mid } as React.CSSProperties}>
          <i style={{ left: "8%" }} />
          <i style={{ left: mid }} />
          <i style={{ left: "92%" }} data-over />
        </div>
        <div className={s.ticks}>
          <span>
            Quote<b>{usd(spent)}</b>
          </span>
          <span>
            Ceiling<b>{usd(ceiling)}</b>
          </span>
          <span data-over>
            Limit<b>{usd(limit)}</b>
          </span>
        </div>
      </div>
    ),
  },
  {
    area: "rules",
    q: "Can Onpar change the rules?",
    a: "Only within caps written into the code. Onpar can also upgrade the code, and every change is published on Stellar.",
    show: () => (
      <div className={s.meters}>
        <Meter label="Over the market" now={MAX_DEVIATION_PCT} cap={CAP_PCT} unit="%" />
        <Meter label="Price age" now={MAX_PRICE_AGE / 60} cap={CAP_AGE_MIN} unit=" min" />
      </div>
    ),
  },
  {
    area: "coins",
    q: "Which currencies work?",
    a: "Merchants bill in USDC or EURC. Customers pay with any of three.",
    show: () => (
      <div className={s.coins}>
        {["USDC", "EURC", "XLM"].map((t) => (
          <span key={t}>
            <TokenIcon symbol={t} size={46} />
            {t}
          </span>
        ))}
      </div>
    ),
  },
];

function Meter({ label, now, cap, unit }: { label: string; now: number; cap: number; unit: string }) {
  return (
    <div>
      <div className={s.meterHead}>
        <span>{label}</span>
        <span>
          <b>
            {now}
            {unit}
          </b>{" "}
          today · cap {cap}
          {unit}
        </span>
      </div>
      <div className={s.bar}>
        <i data-fill style={{ width: `${(now / cap) * 100}%` }} />
      </div>
    </div>
  );
}

/** Plain answers to what a merchant or payer would ask, each shown with real numbers. */
export function Answers() {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-rise]", {
        y: 24,
        opacity: 0,
        duration: 0.8,
        ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 75%", once: true },
      });
      gsap
        .timeline({ scrollTrigger: { trigger: "[data-bento]", start: "top 75%", once: true }, defaults: { ease: "expo.out" } })
        .from("[data-card]", { y: 40, opacity: 0, duration: 0.9, stagger: 0.07 })
        .from("[data-step]", { x: -10, opacity: 0, duration: 0.5, stagger: 0.1 }, 0.3)
        .from("[data-fill]", { scaleX: 0, transformOrigin: "left", duration: 0.9, stagger: 0.1, ease: "power3.out" }, 0.5);
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="answers" className={p.panel} aria-labelledby="answers-title">
      <div className={p.inner}>
        <h2 id="answers-title" className={`${p.h2} ${s.title}`} data-rise>
          Honest answers. <span className={p.dim}>Limits included.</span>
        </h2>

        <div className={s.bento} data-bento>
          {QAS.map((x) => (
            <article key={x.area} className={s.card} style={{ gridArea: x.area }} data-area={x.area} data-card>
              <h3>{x.q}</h3>
              <p>{x.a}</p>
              <div className={s.visual}>{x.show()}</div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

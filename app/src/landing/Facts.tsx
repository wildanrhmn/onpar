import { useLayoutEffect, useRef } from "react";
import { gsap, reduceMotion } from "../effects/motion";
import { MAX_DEVIATION_PCT, MAX_PRICE_AGE } from "../lib/market";
import { MAINNET } from "../config/mainnet";
import p from "./panel.module.css";
import s from "./Facts.module.css";

const exchanges = [...new Set(MAINNET.venues.map((v) => v.kind))].join(" and ");

const FACTS = [
  { term: "Refused above", value: `${MAX_DEVIATION_PCT}% over market`, note: "A route that asks for more can't be used." },
  { term: "Market price", value: "Reflector", note: "An independent price feed on Stellar." },
  { term: "Price age", value: `${MAX_PRICE_AGE / 60} minutes at most`, note: "If prices are older, payments wait." },
  { term: "Merchant receives", value: "The exact invoice", note: "Set by the invoice, never by the route." },
  { term: "Exchanges", value: exchanges, note: "Every pool is quoted, and the cheapest fair one is used." },
  { term: "Funds held by Onpar", value: "None", note: "Each payment settles in one transaction. Anything unused goes back to the payer." },
];

/** The rules every payment follows, stated once, plainly. */
export function Facts() {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-fact]", {
        y: 24,
        opacity: 0,
        duration: 0.8,
        stagger: 0.06,
        ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 80%", once: true },
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} className={p.panel} aria-labelledby="facts-title">
      <div className={`${p.inner} ${s.grid}`}>
        <div>
          <h2 id="facts-title" className={p.h2}>
            The rules. <span className={p.dim}>All of them.</span>
          </h2>
          <p className={`${p.lead} ${s.lead}`}>They're checked where the payment settles, so no app, wallet or exchange can skip them.</p>
        </div>
        <dl className={s.list}>
          {FACTS.map((f) => (
            <div key={f.term} className={s.fact} data-fact>
              <dt>{f.term}</dt>
              <dd className={s.value}>{f.value}</dd>
              <dd className={s.note}>{f.note}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

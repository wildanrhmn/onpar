import { useId, useLayoutEffect, useRef, useState } from "react";
import { gsap, reduceMotion } from "../effects/motion";
import { MAX_DEVIATION_PCT, MAX_PRICE_AGE } from "../lib/market";
import { SLIPPAGE_BPS } from "../lib/onpar";
import { Eyebrow } from "./Eyebrow";
import s from "./Faq.module.css";

// Caps written into the contract (GUARD_DEVIATION_CAP_BPS, GUARD_PRICE_AGE_CAP).
const CAP_PCT = 20;
const CAP_AGE_MIN = 60;
const CEILING = `${Number(SLIPPAGE_BPS) / 100}%`;

const QAS = [
  { q: "What does it cost?", a: "Onpar takes nothing. The customer pays Stellar's network fee, and the exchange's fee is already in the quote." },
  { q: "Does Onpar ever hold the money?", a: "No. Each payment settles in one transaction. Whatever the exchange didn't need goes straight back to the payer." },
  { q: "What if no route is fair?", a: "Then that route can't be used. The customer can pay in the invoice's own currency, or try again when the market settles." },
  {
    q: "Why would an exchange ask 15% more?",
    a: "A small pool can't take a large payment without moving its own price. The quote is real, just a bad deal, so Onpar won't use it.",
  },
  {
    q: "What if the price moves while paying?",
    a: `The customer signs a ceiling of the quote plus ${CEILING}. Past that, or past the ${MAX_DEVIATION_PCT}% limit, nothing moves.`,
  },
  {
    q: "Can Onpar change the rules?",
    a: `Only within caps written into the code: at most ${CAP_PCT}% over the market and prices at most ${CAP_AGE_MIN} minutes old (today ${MAX_DEVIATION_PCT}% and ${MAX_PRICE_AGE / 60}). Onpar can also upgrade the code, and every change is published on Stellar.`,
  },
  { q: "Which currencies work?", a: "Merchants bill in USDC or EURC. Customers pay with USDC, EURC or XLM." },
];

/** Plain answers, one open at a time. */
export function Faq() {
  const root = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<number | null>(0);
  const id = useId();

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-title]", { yPercent: 60, autoAlpha: 0, duration: 1.2, ease: "power4.out", scrollTrigger: { trigger: el, start: "top 75%", once: true } });
      gsap.from("[data-qa]", { y: 60, autoAlpha: 0, duration: 0.9, stagger: 0.07, ease: "power3.out", scrollTrigger: { trigger: "[data-list]", start: "top 85%", once: true } });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="faq" className={s.section} aria-labelledby="faq-title">
      <Eyebrow className={s.eyebrow}>Any questions?</Eyebrow>
      <h2 id="faq-title" className={s.title} data-title>
        FAQ
      </h2>
      <ul className={s.list} data-list>
        {QAS.map((x, i) => {
          const shown = open === i;
          return (
            <li key={x.q} className={s.item} data-open={shown || undefined} data-qa>
              <h3>
                <button type="button" aria-expanded={shown} aria-controls={`${id}-${i}`} onClick={() => setOpen(shown ? null : i)}>
                  {x.q}
                  <span className={s.plus} aria-hidden="true" />
                </button>
              </h3>
              <div id={`${id}-${i}`} className={s.answer} role="region" aria-hidden={!shown}>
                <p>{x.a}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

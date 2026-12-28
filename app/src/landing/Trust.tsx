import { useLayoutEffect, useRef } from "react";
import { gsap, reduceMotion, SplitText } from "../effects/motion";
import { MAX_DEVIATION_PCT } from "../lib/market";
import { TokenIcon } from "../ui/TokenChip";
import { Tile } from "./Tile";
import s from "./Trust.module.css";

const ROWS = [
  { venue: "Aquarius", by: "+0.14%", ok: true },
  { venue: "Aquarius", by: "+0.20%", ok: true },
  { venue: "Soroswap", by: "+15.52%", ok: false },
];

/** Three promises the contract keeps, each on its own coloured card. */
export function Trust() {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      const split = SplitText.create("[data-title]", { type: "lines", mask: "lines" });
      gsap.from(split.lines, { yPercent: 120, duration: 1.2, stagger: 0.1, ease: "power4.out", scrollTrigger: { trigger: el, start: "top 75%", once: true } });
      gsap
        .timeline({ scrollTrigger: { trigger: "[data-cards]", start: "top 85%", once: true } })
        .fromTo("[data-promise]", { y: "20rem", scale: 0.8, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 1, stagger: 0.1, ease: "power3.out" });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} className={s.section} aria-labelledby="trust-title">
      <h2 id="trust-title" className={s.title} data-title>
        Fair by rule,
        <br />
        not by promise.
      </h2>

      <div className={s.cards} data-cards>
        <article className={s.card} data-tone="sky" data-promise>
          <p>Onpar takes no cut. The customer pays Stellar's network fee, and the exchange's fee is already in the quote.</p>
          <div className={s.zero} aria-hidden="true">
            <Tile className={s.tile} />
            <b>0.00</b>
            <svg className={s.cursor} viewBox="0 0 24 24" width="44" height="44">
              <path d="M4 3l15 7-6.5 2L10 19z" fill="var(--lemon)" stroke="#0f0f0f" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
          </div>
        </article>

        <article className={s.card} data-tone="baby" data-promise>
          <p>No route more than {MAX_DEVIATION_PCT}% over the market price gets through. Checked the moment the payment settles.</p>
          <ul className={s.rows} aria-hidden="true">
            {ROWS.map((r, i) => (
              <li key={i} data-ok={r.ok || undefined}>
                <span className={s.dot} />
                {r.venue}
                <b>{r.by}</b>
                <svg viewBox="0 0 16 16" width="16" height="16">
                  <path d={r.ok ? "M3.5 8.5l3 3 6-7" : "M4.5 4.5l7 7m0-7l-7 7"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </li>
            ))}
          </ul>
        </article>

        <article className={s.card} data-tone="lemon" data-promise>
          <p>Whatever the exchange didn't need goes straight back to the payer, in the same transaction.</p>
          <div className={s.chat} aria-hidden="true">
            <span className={s.bubble}>
              <Tile className={s.avatar} />
              <span>
                <TokenIcon symbol="EURC" size={20} /> 1,000.00 EURC received
              </span>
            </span>
            <span className={`${s.bubble} ${s.reply}`}>
              <span>
                <TokenIcon symbol="USDC" size={20} /> 5.35 USDC back to you
              </span>
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}

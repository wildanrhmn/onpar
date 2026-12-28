import { useLayoutEffect, useRef } from "react";
import { gsap, reduceMotion, SplitText } from "../effects/motion";
import { COMPARED_AMOUNT } from "../lib/market";
import { SNAPSHOT_AT, snapshotCheck } from "../lib/snapshot";
import { TokenIcon } from "../ui/TokenChip";
import { Eyebrow } from "./Eyebrow";
import { units } from "./scale";
import s from "./Statement.module.css";

// The worst quote recorded for 1,000 USDC paid with XLM, as a multiple of the market price.
const worst = snapshotCheck("USDC", "XLM", COMPARED_AMOUNT)!
  .routes.filter((r) => r.quote)
  .reduce((m, r) => Math.max(m, units(r.quote!.amount_in) / units(r.quote!.fair_in)), 0);
const times = `${Math.round(worst)}×`;
const recorded = SNAPSHOT_AT.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** One real quote, said plainly: what an exchange asked, and what Onpar did about it. */
export function Statement() {
  const title = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const el = title.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      const split = SplitText.create(el, { type: "lines", mask: "lines", linesClass: s.line });
      const trigger = { trigger: el, start: "top 78%", once: true };
      gsap.from(split.lines, { yPercent: 120, duration: 1.2, stagger: 0.1, ease: "power4.out", scrollTrigger: trigger });
      gsap.from("[data-chip]", { scale: 0, rotate: -10, duration: 1.2, stagger: 0.25, ease: "elastic.out(1, 0.55)", delay: 0.45, scrollTrigger: trigger });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section className={s.section}>
      <Eyebrow>A real quote · Stellar mainnet, {recorded}</Eyebrow>
      <h2 ref={title} className={s.title} aria-label={`An exchange asked ${Math.round(worst)} times the market rate. Onpar said no.`}>
        An exchange asked{" "}
        <span className={s.rate} data-chip aria-hidden="true">
          <TokenIcon symbol="XLM" size={64} />
          {times}
        </span>
        <br className={s.br} /> the market rate.
        <br className={s.br} /> Onpar said{" "}
        <span className={s.no} data-chip aria-hidden="true">
          no
        </span>
        .
      </h2>
    </section>
  );
}

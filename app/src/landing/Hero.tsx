import { useLayoutEffect, useRef } from "react";
import { gsap, reduceMotion, SplitText } from "../effects/motion";
import { PillLink } from "../ui/Pill";
import { ParCheck } from "./ParCheck";
import s from "./Hero.module.css";

export function Hero() {
  const root = useRef<HTMLElement>(null);

  // Words tip up into place, the copy follows, and the check is dealt in from below.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      const split = SplitText.create(el.querySelectorAll("h1 [data-line]"), { type: "words" });
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .from(split.words, { yPercent: 50, rotateX: -45, opacity: 0, transformOrigin: "50% 100%", duration: 0.9, stagger: 0.05 }, 0.1)
        .from("[data-hero=copy]", { y: 14, opacity: 0, duration: 0.6, stagger: 0.08, ease: "power3.out" }, 0.35)
        .from("[data-hero=card]", { y: 140, opacity: 0, duration: 1.3 }, 0.4);
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} className={s.hero} aria-labelledby="hero-title">
      <div className={s.grid}>
        <div className={s.copy}>
          <h1 id="hero-title" className={s.title}>
            <span data-line>Every conversion, checked.</span> <span data-line className={s.dim}>Bad rates are refused.</span>
          </h1>
          <p className={s.lead} data-hero="copy">
            Onpar settles payments across currencies on Stellar. Every route is priced against an independent market rate,
            and one that overcharges can't go through.
          </p>
          <div className={s.actions} data-hero="copy">
            <PillLink to="/links">Create a payment link</PillLink>
            <a className={s.quiet} href="#how">
              See how it works
            </a>
          </div>
        </div>
        <ParCheck />
      </div>
    </section>
  );
}

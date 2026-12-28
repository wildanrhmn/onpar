import { useLayoutEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { gsap, reduceMotion } from "../effects/motion";
import { Coins } from "./Coins";
import { Tile } from "./Tile";
import s from "./Hero.module.css";

/** The opening line with the mark set between its words, then one way in. */
export function Hero() {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ delay: 0.15 })
        .from("[data-kicker] span", { yPercent: 110, duration: 1, stagger: 0.08, ease: "power3.out" }, 0)
        .from("[data-left]", { x: "12rem", autoAlpha: 0, duration: 1.3, ease: "power4.out" }, 0.1)
        .from("[data-right]", { x: "-12rem", autoAlpha: 0, duration: 1.3, ease: "power4.out" }, 0.1)
        .from("[data-tile]", { scale: 0, rotate: -90, duration: 1.3, ease: "elastic.out(1, 0.6)" }, 0.25)
        .from("[data-cta]", { y: 40, autoAlpha: 0, duration: 0.9, ease: "power3.out" }, 0.55);

      gsap.to("[data-lift]", {
        scale: 0.8,
        autoAlpha: 0,
        ease: "power1.inOut",
        scrollTrigger: { trigger: el, start: "top top", end: "+=80%", scrub: 1 },
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="top" className={s.hero}>
      <div className={s.inner} data-lift>
        <p className={s.kicker} data-kicker>
          <span>Accept USDC, EURC or XLM.</span>
          <span>Never more than the market rate.</span>
        </p>
        <h1 className={s.title} aria-label="Get paid on par.">
          <span data-left>Get paid</span>
          <Tile className={s.tile} data-tile />
          <span data-right>on par.</span>
        </h1>
        <Link to="/links" className={s.cta} data-cta>
          <Coins size={28} />
          Create a payment link
        </Link>
      </div>
    </section>
  );
}

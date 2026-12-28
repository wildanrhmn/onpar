import { useLayoutEffect, useRef, type ReactNode } from "react";
import { gsap, reduceMotion, revealHeadline } from "../effects/motion";
import s from "./Intro.module.css";

/** Plays the page entrance each time the page changes phase (loading → open → paid). */
/** With `split`, the head sits on the left and the card on the right, on wide screens. */
export function Intro({ phase, split, children }: { phase: string; split?: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
      const h1 = el.querySelector("h1");
      if (h1) revealHeadline(h1, 0, tl);
      tl.from("[data-intro=kicker]", { opacity: 0, y: 10, duration: 1 }, 0)
        .from("[data-intro=sub]", { opacity: 0, y: 18, filter: "blur(8px)", duration: 1.3 }, 0.5)
        .from("[data-intro=actions]", { opacity: 0, y: 14, duration: 1.2 }, 0.7)
        .from("[data-intro=card]", { opacity: 0, y: 56, scale: 0.97, filter: "blur(10px)", duration: 1.7 }, phase === "loading" ? 0 : 0.6)
        .from("[data-intro=note]", { opacity: 0, duration: 1.2, ease: "power2.out" }, 1.2);
    }, el);
    return () => ctx.revert();
  }, [phase]);
  return (
    <div ref={root} className={split ? s.split : s.stack}>
      {children}
    </div>
  );
}

type HeadProps = { kicker?: string; title: string; dim: string; sub?: string };

export function Head({ kicker, title, dim, sub }: HeadProps) {
  return (
    <header className={s.head}>
      {kicker && (
        <p className={s.kicker} data-intro="kicker">
          <i aria-hidden="true" />
          {kicker}
        </p>
      )}
      <h1 className={s.title}>
        <span data-line>{title}</span> <span data-line className={s.dim}>{dim}</span>
      </h1>
      {sub && <p className={s.sub} data-intro="sub">{sub}</p>}
    </header>
  );
}

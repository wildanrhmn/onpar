import { useLayoutEffect, useRef } from "react";
import { gsap, reduceMotion } from "../effects/motion";
import s from "./Eyebrow.module.css";

/** A small label led by a green dot that drops into place when it scrolls in. */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  const root = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ scrollTrigger: { trigger: el, start: "top 88%", once: true } })
        .from("[data-text]", { x: "6rem", autoAlpha: 0, duration: 0.8, ease: "power3.out" }, 0.1)
        .fromTo("[data-dot]", { y: "-4rem", autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.5, ease: "elastic.out(1, 0.4)" }, 0.5);
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <p ref={root} className={`${s.eyebrow} ${className ?? ""}`}>
      <span className={s.dot} data-dot aria-hidden="true" />
      <span data-text>{children}</span>
    </p>
  );
}

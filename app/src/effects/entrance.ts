import { useLayoutEffect, type RefObject } from "react";
import { gsap, reduceMotion, SplitText } from "./motion";

/**
 * The landing's entrance for the app pages: headline lines rise from behind a mask, the label's dot
 * drops in, the rest follows. Runs again whenever `key` changes, such as an invoice getting paid.
 */
export function useEntrance(root: RefObject<HTMLElement | null>, key?: unknown) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      const has = (q: string) => el.querySelector(q) !== null;
      const lines = el.querySelectorAll("h1 [data-line]");
      if (lines.length) {
        const split = SplitText.create(lines, { type: "lines", mask: "lines" });
        tl.from(split.lines, { yPercent: 120, duration: 1.2, stagger: 0.1, ease: "power4.out" }, 0);
      }
      if (has("[data-eyebrow]")) {
        tl.from("[data-eyebrow]", { x: "3rem", autoAlpha: 0, duration: 0.8, ease: "power3.out" }, 0).from(
          "[data-eyebrow] i",
          { y: "-2.5rem", autoAlpha: 0, duration: 1.4, ease: "elastic.out(1, 0.4)" },
          0.3,
        );
      }
      if (has("[data-rise]")) tl.from("[data-rise]", { y: 30, autoAlpha: 0, duration: 0.9, stagger: 0.06, ease: "power3.out" }, 0.25);
      if (has("[data-builder]")) tl.from("[data-builder]", { y: 90, scale: 0.97, autoAlpha: 0, duration: 1.3, ease: "power4.out" }, 0.3);
      if (has("[data-ticket]")) tl.from("[data-ticket]", { y: 40, autoAlpha: 0, duration: 1, ease: "power3.out" }, 0.55);
    }, el);
    return () => ctx.revert();
  }, [root, key]);
}

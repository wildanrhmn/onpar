import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect } from "react";
import { gsap, reduceMotion, ScrollTrigger } from "./motion";

let lenis: Lenis | null = null;

/** Eased page scrolling for the landing, driven by GSAP's ticker so ScrollTrigger stays in step. */
export function useSmoothScroll() {
  useEffect(() => {
    if (reduceMotion()) return;
    const l = new Lenis({ lerp: 0.1 });
    const tick = (t: number) => l.raf(t * 1000);
    l.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    lenis = l;
    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      l.destroy();
      lenis = null;
    };
  }, []);
}

export function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { duration: 1.4 });
  else el.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" });
}

/** For in-page links: scroll with the page's easing instead of jumping. */
export const goTo = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault();
  scrollToId(id);
};

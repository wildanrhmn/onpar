import { gsap } from "gsap";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(SplitText, ScrollTrigger, ScrambleTextPlugin);

export const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export { gsap, SplitText, ScrollTrigger };

/** Leyden's headline entrance: characters rise out of a blur. */
export function revealHeadline(el: Element, at = 0, tl = gsap.timeline()) {
  const split = SplitText.create(el.querySelectorAll("[data-line]"), { type: "words,chars" });
  tl.from(split.chars, { opacity: 0, yPercent: 35, filter: "blur(16px)", duration: 1.5, stagger: 0.024, ease: "expo.out" }, at)
    .add(() => gsap.set(split.chars, { clearProps: "filter" }));
  return tl;
}

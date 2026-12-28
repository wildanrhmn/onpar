import { gsap } from "gsap";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(SplitText, ScrollTrigger, ScrambleTextPlugin);

export const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export { gsap, SplitText, ScrollTrigger };


import { useEffect, useRef } from "react";
import { startFluid } from "../lib/fluid";
import { gsap, reduceMotion } from "../lib/motion";
import s from "./Fluid.module.css";

const OPTIONS = { background: "#ffffff", palette: ["#9cf2d3", "#5ee4b8", "#7cc7ff"], strength: 0.55 };

/** The ambient fluid behind every page; off on phones and with reduced motion. */
export function Fluid() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reduceMotion() || matchMedia("(max-width: 760px)").matches) return;
    const fluid = startFluid(canvas, OPTIONS);
    if (!fluid) return;
    gsap.to(canvas, { opacity: 1, duration: 2.4, ease: "power2.inOut" });
    const onBurst = (e: Event) => {
      const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail;
      fluid.burst(x, y);
    };
    addEventListener("tender:burst", onBurst);
    return () => {
      removeEventListener("tender:burst", onBurst);
      fluid.stop();
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className={s.fluid} aria-hidden="true" />
      <div className={s.veil} aria-hidden="true" />
    </>
  );
}


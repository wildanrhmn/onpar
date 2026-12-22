import { useLayoutEffect, useRef } from "react";
import { gsap, reduceMotion } from "../effects/motion";

/** A number that counts to its new value instead of jumping. `value` is already formatted. */
export function Num({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const to = Number(value.replace(/,/g, ""));
    const from = shown.current;
    shown.current = to;
    if (from === null || from === to || !Number.isFinite(to) || reduceMotion()) {
      el.textContent = value;
      return;
    }
    const decimals = value.split(".")[1]?.length ?? 0;
    const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const o = { v: from };
    const tween = gsap.to(o, { v: to, duration: 0.8, ease: "expo.out", onUpdate: () => { el.textContent = fmt(o.v); }, onComplete: () => { el.textContent = value; } });
    return () => {
      tween.kill();
    };
  }, [value]);

  return <span ref={ref} className={className} style={{ fontVariantNumeric: "tabular-nums" }}>{value}</span>;
}

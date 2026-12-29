import { useLayoutEffect, useRef } from "react";
import { MAX_DEVIATION_PCT } from "../lib/market";
import { gsap, reduceMotion } from "../effects/motion";
import type { RouteQuote } from "../lib/onpar";
import { BREAK, LIMIT, overBy, PAR, pct, place } from "./scale";
import s from "./ParScale.module.css";

type Props = {
  routes: RouteQuote[];
  ready: boolean;
  stale?: boolean;
  hover?: string | null;
  className?: string;
};

/** The par line: market price at the tick, the allowance as a band, each quote as a dot. */
export function ParScale({ routes, ready, stale = false, hover = null, className }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const quoted = routes.filter((r) => r.quote);
  // Everything past the break sits on one spot, so those quotes share one label: the lowest of them.
  const broken = quoted.filter((r) => pct(r.quote!.deviation_bps) > BREAK).sort((a, b) => (a.quote!.deviation_bps < b.quote!.deviation_bps ? -1 : 1));

  // Dots arrive from the par line. The entrance only offsets them (a transform), so it never fights
  // their position: when prices change, React moves them and CSS glides them there.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !ready || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-dot]", {
        // Worked out after the delay, when a change of currency may already have taken the dot away.
        x: (_: number, dot: HTMLElement) => ((dot.parentElement?.clientWidth ?? 0) * PAR) / 100 - (dot.offsetLeft + dot.offsetWidth / 2),
        opacity: 0,
        duration: 1.1,
        ease: "expo.out",
        stagger: 0.08,
        delay: 0.2,
        clearProps: "transform,opacity",
      });
      gsap.from("[data-break]", { opacity: 0, scaleY: 0.4, duration: 0.5, delay: 0.7 });
    }, el);
    return () => ctx.revert();
  }, [ready]);

  return (
    <div ref={root} className={[s.scale, className].filter(Boolean).join(" ")} data-stale={stale || undefined} aria-hidden="true">
      <div className={s.track}>
        <span className={s.under} style={{ width: `${PAR}%` }} />
        <span className={s.band} style={{ left: `${PAR}%`, width: `${LIMIT - PAR}%` }} />
        <span className={s.over} style={{ left: `${LIMIT}%` }} />
        <span className={s.par} style={{ left: `${PAR}%` }} />
        <span className={s.limit} style={{ left: `${LIMIT}%` }} />
        {broken.length > 0 && <span className={s.break} data-break style={{ left: "88%" }} />}
        {quoted.map((r) => {
          const dev = pct(r.quote!.deviation_bps);
          return (
            <span
              key={r.venue}
              data-dot
              className={s.dot}
              data-state={r.quote!.within_guard ? "fair" : "refused"}
              data-hover={hover === r.venue || undefined}
              style={{ left: `${place(dev)}%` }}
            >
              {r === broken[0] && <b>{broken.length > 1 ? `from ${overBy(r.quote!)}` : overBy(r.quote!)}</b>}
            </span>
          );
        })}
      </div>
      <div className={s.ticks}>
        <span style={{ left: `${PAR}%` }}>Market</span>
        <span style={{ left: `${LIMIT}%` }}>+{MAX_DEVIATION_PCT}%</span>
      </div>
    </div>
  );
}

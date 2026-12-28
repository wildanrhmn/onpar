import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { money } from "../lib/format";
import { COMPARED_AMOUNT, COMPARED_PAIRS, MAX_DEVIATION_PCT, type Check } from "../lib/market";
import { SNAPSHOT_AT, snapshotCheck } from "../lib/snapshot";
import { gsap, reduceMotion } from "../effects/motion";
import { useComparison } from "../hooks/useComparison";
import { TokenIcon } from "../ui/TokenChip";
import { Eyebrow } from "./Eyebrow";
import { overBy } from "./scale";
import s from "./RouteWheel.module.css";

const ROW = 104;
const whole = money(COMPARED_AMOUNT, 7, { max: 0, min: 0 });
const utc = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

// Until mainnet answers, the wheel turns on the prices recorded on 22 Dec.
const RECORDED = COMPARED_PAIRS.map(({ out, pay }) => snapshotCheck(out, pay, COMPARED_AMOUNT)!);

type Item = { key: string; venue: string; pool: string; out: string; pay: string; by: string; refused: boolean };

function itemsOf(checks: Check[]): Item[] {
  return checks.flatMap((c, i) => {
    const { out, pay } = COMPARED_PAIRS[i];
    return c.routes
      .filter((r) => r.quote)
      .map((r) => {
        const [venue, ...pool] = r.label.split(" ");
        return { key: `${out}-${pay}-${r.venue}`, venue, pool: pool.join(" "), out, pay, by: overBy(r.quote!), refused: !r.quote!.within_guard };
      });
  });
}

/** Every route for four real payments, turning past on a wheel: fair ones pass, the rest are refused. */
export function RouteWheel() {
  const root = useRef<HTMLElement>(null);
  const wheel = useRef<HTMLUListElement>(null);
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);
  const { result, running, run } = useComparison(near);
  const items = useMemo(() => itemsOf(result?.checks ?? RECORDED), [result]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setNear(true);
        setVisible(e.isIntersecting);
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Each row sits on an arc: the one in the middle is nearest, the rest curve away and fade.
  useLayoutEffect(() => {
    const list = wheel.current;
    if (!list) return;
    const rows = [...list.children] as HTMLElement[];
    const n = rows.length;
    const state = { p: 0 };
    const render = () => {
      rows.forEach((row, i) => {
        let d = (((i - state.p) % n) + n) % n;
        if (d > n / 2) d -= n;
        const a = Math.abs(d);
        gsap.set(row, { y: d * ROW, opacity: Math.max(0, 1 - a * 0.26) });
        row.style.setProperty("--arc", `${a * a * 22}px`);
        row.style.setProperty("--shrink", `${1 - Math.min(a, 4) * 0.05}`);
        row.toggleAttribute("data-current", a < 0.5);
      });
    };
    render();
    if (!visible || reduceMotion() || n < 2) return;
    let step: gsap.core.Tween | null = null;
    const turn = () => {
      step = gsap.to(state, {
        p: Math.round(state.p) + 1,
        duration: 0.9,
        ease: "power3.inOut",
        onUpdate: render,
        onComplete: () => {
          step = gsap.delayedCall(1.5, turn);
        },
      });
    };
    step = gsap.delayedCall(1, turn);
    return () => {
      step?.kill();
    };
  }, [items, visible]);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-rise]", { y: 60, autoAlpha: 0, duration: 1, stagger: 0.1, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 70%", once: true } });
    }, el);
    return () => ctx.revert();
  }, []);

  const refused = items.filter((x) => x.refused).length;
  const live = !!result && !result.snapshot;

  return (
    <section ref={root} id="routes" className={s.section} aria-labelledby="routes-title">
      <div className={s.text}>
        <Eyebrow>Live on Stellar mainnet</Eyebrow>
        <h2 id="routes-title" className={s.title} data-rise>
          Every route.
          <br />
          One check.
        </h2>
        <p className={s.summary} data-rise>
          Four real payments of {whole}, priced on every exchange. More than {MAX_DEVIATION_PCT}% over the market and the route is refused.
        </p>
        <div className={s.status} data-rise>
          <span className={s.live} data-live={live || undefined} aria-hidden="true" />
          <span aria-live="polite">
            <span>
              <b>
                {refused} of {items.length}
              </b>{" "}
              routes refused
            </span>
            <small>{live ? `Checked ${utc(result!.at)} UTC` : `Recorded ${day(result?.at ?? SNAPSHOT_AT)}`}</small>
          </span>
          <button type="button" className={s.again} onClick={run} disabled={running || !result} data-running={running || undefined} aria-label="Check every route again">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      <div className={s.window} aria-label="Quotes for each route">
        <ul ref={wheel} className={s.wheel}>
          {items.map((x) => (
            <li key={x.key} className={s.row} data-state={x.refused ? "refused" : "fair"}>
              <span className={s.pair} aria-hidden="true">
                <TokenIcon symbol={x.out} size={34} />
                <TokenIcon symbol={x.pay} size={34} />
              </span>
              <span className={s.name}>
                <b>{x.venue}</b>
                <small>
                  {whole} {x.out} paid with {x.pay}
                  {x.pool && ` · ${x.pool}`}
                </small>
              </span>
              <span className={s.verdict}>
                <i>{x.by}</i>
                <em>{x.refused ? "Refused" : "Fair"}</em>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { money } from "../lib/format";
import { COMPARED_AMOUNT, COMPARED_PAIRS, MAX_DEVIATION_PCT, type Check } from "../lib/market";
import { gsap, reduceMotion } from "../effects/motion";
import { useComparison } from "../hooks/useComparison";
import { TokenIcon } from "../ui/TokenChip";
import { ParScale } from "./ParScale";
import { overMarket, overpaid, signed } from "./scale";
import p from "./panel.module.css";
import s from "./HiddenCost.module.css";

const utcTime = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const utcDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The same payment priced on every route, live: where quotes drift from the market and what that costs. */
export function HiddenCost() {
  const root = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const { result, running, run } = useComparison(near);

  // Prices are fetched only once the section is close to the screen.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-rise]", {
        y: 32,
        opacity: 0,
        duration: 0.9,
        stagger: 0.07,
        ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 75%", once: true },
      });
    }, el);
    return () => ctx.revert();
  }, []);

  const refusedCount = result?.checks.filter((c) => c.routes.some((r) => r.quote && !r.quote.within_guard)).length ?? 0;
  const when = result ? (result.snapshot ? `On ${utcDay(result.at)}` : "Right now") : null;

  return (
    <section ref={root} id="cost" className={`${p.panel} ${s.night}`} aria-labelledby="cost-title">
      <div className={p.inner}>
        <div className={s.head}>
          <h2 id="cost-title" className={p.h2} data-rise>
            A quote can sit far from the market. <span className={p.dim}>Nothing in the payment shows it.</span>
          </h2>
          <div data-rise>
            <p className={p.lead}>
              Stellar has more than one place to swap, and a thin pool can quote well away from the going rate. A wallet that
              takes the quote as given pays the difference. Onpar checks every quote against the market price first.
            </p>
            <p className={s.summary} aria-live="polite">
              {result ? (
                <>
                  {when}, <b>{refusedCount} of {result.checks.length}</b> payments below have a route Onpar would refuse.
                </>
              ) : (
                "Checking every route…"
              )}
            </p>
          </div>
        </div>

        <ul className={s.rows}>
          {COMPARED_PAIRS.map((pair, i) => (
            <Row key={`${pair.out}-${pair.pay}`} out={pair.out} pay={pair.pay} check={result?.checks[i]} />
          ))}
        </ul>

        <div className={s.foot} data-rise>
          <span>
            {result
              ? `Market prices from Reflector. ${result.snapshot ? `Recorded ${utcDay(result.at)}, ${utcTime(result.at)} UTC; live prices couldn't be reached.` : `Checked at ${utcTime(result.at)} UTC.`}`
              : "Market prices from Reflector."}
          </span>
          <button type="button" className={s.again} onClick={run} disabled={running || !result}>
            {running ? "Checking…" : "Run it again"}
          </button>
        </div>
      </div>
    </section>
  );
}

function Row({ out, pay, check }: { out: string; pay: string; check?: Check }) {
  const quoted = check?.routes.filter((r) => r.quote) ?? [];
  const worst = quoted.reduce<(typeof quoted)[number] | undefined>((w, r) => (!w || r.quote!.amount_in > w.quote!.amount_in ? r : w), undefined);
  const refused = !!worst && !worst.quote!.within_guard;

  return (
    <li className={s.row} data-rise data-state={!check ? "loading" : refused ? "refused" : "fair"}>
      <div className={s.payment}>
        <span className={s.pair} aria-hidden="true">
          <TokenIcon symbol={out} size={28} />
          <TokenIcon symbol={pay} size={28} />
        </span>
        <span>
          <b>{money(COMPARED_AMOUNT, 7, { max: 0, min: 0 })} {out}</b>
          <small>paid with {pay}</small>
        </span>
      </div>

      <ParScale className={s.scale} routes={check?.routes ?? []} ready={!!check} stale={check?.stale} />

      <div className={s.outcome}>
        {!check ? (
          <span className={s.wait}>Checking</span>
        ) : !worst ? (
          <span className={s.wait}>No route at this size</span>
        ) : refused ? (
          <>
            <span>
              <b>{overMarket(worst.quote!)}</b>
              <small>
                {worst.label.split(" ")[0]}: {money(overpaid(worst.quote!, COMPARED_AMOUNT), 7, { max: 2 })} {out} more
              </small>
            </span>
            <em>Refused</em>
          </>
        ) : (
          <>
            <span>
              <b>Every quote within {MAX_DEVIATION_PCT}%</b>
              <small>Highest {signed(worst.quote!.deviation_bps)}</small>
            </span>
            <em>Passes</em>
          </>
        )}
      </div>
    </li>
  );
}

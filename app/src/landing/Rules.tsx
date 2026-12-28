import { useLayoutEffect, useRef } from "react";
import { MAINNET } from "../config/mainnet";
import { gsap } from "../effects/motion";
import { money } from "../lib/format";
import { COMPARED_AMOUNT, MAX_DEVIATION_PCT, MAX_PRICE_AGE } from "../lib/market";
import { snapshotCheck } from "../lib/snapshot";
import { TokenIcon } from "../ui/TokenChip";
import { Eyebrow } from "./Eyebrow";
import { ParScale } from "./ParScale";
import { overBy } from "./scale";
import s from "./Rules.module.css";

const check = snapshotCheck("EURC", "USDC", COMPARED_AMOUNT)!;
const rate = (out: "EURC" | "USDC", pay: "USDC" | "XLM") => money(snapshotCheck(out, pay, COMPARED_AMOUNT)!.fair / 1000n, 7, { max: 4, min: 4 });
const exchanges = [...new Set(MAINNET.venues.map((v) => v.kind))].join(" and ");

const RULES = [
  {
    title: `${MAX_DEVIATION_PCT}% over market`,
    text: "Refused above that. A route that asks for more can't be used.",
    art: <ParScale routes={check.routes} ready className={s.scale} />,
  },
  {
    title: "Reflector prices",
    text: "The market rate comes from an independent price feed on Stellar.",
    art: (
      <ul className={s.rates}>
        {(
          [
            ["EURC", "USDC"],
            ["USDC", "XLM"],
            ["EURC", "XLM"],
          ] as const
        ).map(([out, pay]) => (
          <li key={out + pay}>
            <TokenIcon symbol={out} size={22} />1 {out}
            <b>
              {rate(out, pay)} {pay}
            </b>
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: `${MAX_PRICE_AGE / 60} minutes at most`,
    text: "Older prices and the payment waits until the feed updates.",
    art: (
      <div className={s.meter}>
        <span>
          Price age <b>4 min</b>
        </span>
        <i style={{ "--fill": `${(4 / (MAX_PRICE_AGE / 60)) * 100}%` } as React.CSSProperties} />
        <span>
          Limit <b>{MAX_PRICE_AGE / 60} min</b>
        </span>
      </div>
    ),
  },
  {
    title: exchanges,
    text: "Every pool is quoted, and the cheapest fair one is used.",
    art: (
      <ul className={s.venues}>
        {check.routes
          .filter((r) => r.quote)
          .map((r) => (
            <li key={r.venue} data-ok={r.quote!.within_guard || undefined}>
              {r.label}
              <b>{overBy(r.quote!)}</b>
            </li>
          ))}
      </ul>
    ),
  },
  {
    title: "Nothing held",
    text: "Each payment settles in one transaction. Onpar never holds the money.",
    art: (
      <div className={s.held}>
        <b>0.00</b>
        <span>held by Onpar, ever</span>
      </div>
    ),
  },
  {
    title: "The exact invoice",
    text: "The amount is set by the invoice, never by the route the payer takes.",
    art: (
      <div className={s.paid}>
        <span className={s.tick}>
          <svg viewBox="0 0 16 16" width="18" height="18">
            <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <b>{money(COMPARED_AMOUNT, 7, { max: 2, min: 2 })} EURC</b>
        <span>received, to the cent</span>
      </div>
    ),
  },
];

/** Every rule the contract enforces, in a row that slides sideways as the page scrolls. */
export function Rules() {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", () => {
      const track = el.querySelector<HTMLElement>("[data-track]")!;
      const distance = () => Math.max(0, track.scrollWidth - track.clientWidth);
      // The row is already sliding as the section arrives, so the pin hands over from vertical to sideways without a stop.
      gsap.fromTo(track, { x: () => innerWidth * 0.3 }, { x: 0, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "top top", scrub: 1, invalidateOnRefresh: true } });
      gsap
        .timeline({ scrollTrigger: { trigger: el, start: "top top", end: () => `+=${distance() + innerHeight * 0.3}`, scrub: 1, pin: true, anticipatePin: 1, invalidateOnRefresh: true } })
        .to(el.querySelector("[data-head]"), { y: -24, duration: 0.3, ease: "none" }, 0)
        .to(track.children, { x: () => -distance(), duration: 1, ease: "none" }, 0);
      gsap.from(track.children, { y: 120, autoAlpha: 0, duration: 1, stagger: 0.06, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 70%", once: true } });
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} id="rules" className={s.section} aria-labelledby="rules-title">
      <div className={s.head} data-head>
        <Eyebrow>Checked where the payment settles</Eyebrow>
        <h2 id="rules-title" className={s.title}>
          The rules, all of them.
        </h2>
      </div>
      <ul className={s.track} data-track>
        {RULES.map((r) => (
          <li key={r.title} className={s.rule}>
            <h3>{r.title}</h3>
            <p>{r.text}</p>
            <div className={s.art} aria-hidden="true">
              {r.art}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

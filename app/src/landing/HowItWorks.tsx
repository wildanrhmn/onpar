import { useLayoutEffect, useRef, useState } from "react";
import { withBuffer } from "../lib/amount";
import { money } from "../lib/format";
import { COMPARED_AMOUNT, MAX_DEVIATION_PCT } from "../lib/market";
import { bestRoute, SLIPPAGE_BPS } from "../lib/onpar";
import { SNAPSHOT_AT, snapshotCheck } from "../lib/snapshot";
import { gsap, reduceMotion } from "../effects/motion";
import { TokenIcon } from "../ui/TokenChip";
import { ParScale } from "./ParScale";
import { overBy } from "./scale";
import p from "./panel.module.css";
import s from "./HowItWorks.module.css";

// The worked example is a real payment priced on 22 Dec: 1,000 EURC paid with USDC.
const OUT = "EURC";
const PAY = "USDC";
const check = snapshotCheck(OUT, PAY, COMPARED_AMOUNT)!;
const routes = check.routes.filter((r) => r.quote);
const used = bestRoute(routes)!;
const limit = withBuffer(used.quote!.amount_in, SLIPPAGE_BPS);
const recorded = SNAPSHOT_AT.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const amount = (units: bigint, max = 2) => money(units, 7, { max, min: max });
// What the payer pays rounds up, as in checkout.
const cost = (units: bigint) => money(units, 7, { max: 2, min: 2, roundUp: true });
const venue = (label: string) => label.split(" ")[0];

const STEPS = [
  {
    title: "Send a link in your currency.",
    body: "Set the amount in EURC or USDC and share the link or its QR code. Once it's sent, the amount can't be changed.",
  },
  {
    title: "They pay with what they hold.",
    body: "USDC, EURC or XLM. Before signing, they see what the payment will take from them and the most it can.",
  },
  {
    title: "Every route is checked.",
    body: `Each exchange is asked for a price, and each price is compared with Reflector's market rate. A route more than ${MAX_DEVIATION_PCT}% over is refused; the cheapest fair one is used.`,
  },
  {
    title: "Paid in one transaction.",
    body: "The swap and the payment happen together. You receive exactly what you asked for, and whatever the payer set aside but didn't need goes straight back.",
  },
];

const STATUS = ["Open", "Open", "Checking", "Paid"];

/** A payment from link to receipt: steps on the left, one card on the right that moves with them. */
export function HowItWorks() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const mm = gsap.matchMedia(el);
    // Only the wide layout pins the card; on phones each step carries its own card.
    mm.add("(min-width: 901px)", () => {
      el.querySelectorAll("[data-step]").forEach((step, i) => {
        gsap.timeline({
          scrollTrigger: { trigger: step, start: "top 55%", end: "bottom 55%", onToggle: (t) => t.isActive && setActive(i) },
        });
      });
      gsap.fromTo(
        "[data-rail]",
        { scaleY: 0 },
        { scaleY: 1, ease: "none", scrollTrigger: { trigger: "[data-steps]", start: "top 55%", end: "bottom 55%", scrub: true } },
      );
    });
    if (!reduceMotion()) {
      mm.add("(min-width: 0px)", () => {
        gsap.from("[data-rise]", {
          y: 28,
          opacity: 0,
          duration: 0.9,
          stagger: 0.07,
          ease: "expo.out",
          scrollTrigger: { trigger: el, start: "top 75%", once: true },
        });
      });
    }
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} id="how" className={p.panel} aria-labelledby="how-title">
      <div className={p.inner}>
        <h2 id="how-title" className={`${p.h2} ${s.title}`} data-rise>
          From link to receipt. <span className={p.dim}>Checked on the way.</span>
        </h2>

        <div className={s.layout}>
          <ol className={s.steps} data-steps>
            <span className={s.rail} aria-hidden="true">
              <span data-rail />
            </span>
            {STEPS.map((step, i) => (
              <li key={step.title} className={s.step} data-step data-active={i === active || undefined}>
                <span className={s.num}>{i + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
                <div className={s.inline} aria-hidden="true">
                  <Card step={i} />
                </div>
              </li>
            ))}
          </ol>

          <div className={s.stage} aria-hidden="true">
            <Card step={active} />
            <p className={s.note}>
              Prices recorded {recorded} for {amount(COMPARED_AMOUNT, 0)} {OUT} paid with {PAY}.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The payment as the merchant and payer see it at a given step. Every face is drawn so the card keeps one height. */
function Card({ step }: { step: number }) {
  return (
    <div className={s.card} data-step-shown={step}>
      <header className={s.cardHead}>
        <span>Invoice 0042</span>
        <span className={s.status} data-status={STATUS[step]}>
          {STATUS[step]}
        </span>
      </header>
      <div className={s.faces}>
        <Face shown={step === 0}>
          <span className={s.label}>Amount</span>
          <div className={s.big}>
            <TokenIcon symbol={OUT} size={30} />
            {amount(COMPARED_AMOUNT)} <small>{OUT}</small>
          </div>
          <dl className={s.rows}>
            <div>
              <dt>Reference</dt>
              <dd>ORDER-2041</dd>
            </div>
            <div>
              <dt>Expires</dt>
              <dd>In 7 days</dd>
            </div>
          </dl>
          <span className={s.action}>Copy link</span>
        </Face>

        <Face shown={step === 1}>
          <span className={s.label}>Pay with</span>
          <div className={s.tokens}>
            {[PAY, OUT, "XLM"].map((t) => (
              <span key={t} className={s.token} data-picked={t === PAY || undefined}>
                <TokenIcon symbol={t} size={22} />
                {t}
              </span>
            ))}
          </div>
          <dl className={s.rows}>
            <div>
              <dt>You pay</dt>
              <dd>
                {cost(used.quote!.amount_in)} {PAY}
              </dd>
            </div>
            <div>
              <dt>At most</dt>
              <dd>
                {cost(limit)} {PAY}
              </dd>
            </div>
            <div>
              <dt>They receive</dt>
              <dd>
                {amount(COMPARED_AMOUNT)} {OUT}
              </dd>
            </div>
          </dl>
          <span className={s.action}>Pay</span>
        </Face>

        <Face shown={step === 2}>
          <span className={s.label}>
            Market price · {cost(check.fair)} {PAY}
          </span>
          <ParScale className={s.scale} routes={routes} ready={step === 2} />
          <ul className={s.routes}>
            {routes.map((r) => (
              <li key={r.venue} data-state={r.quote!.within_guard ? "fair" : "refused"}>
                <span>{venue(r.label)}</span>
                <span className={`${s.mono} ${s.asked}`}>{cost(r.quote!.amount_in)}</span>
                <span className={s.mono}>{overBy(r.quote!)}</span>
                <em>{r.quote!.within_guard ? (r === used ? "Used" : "Passes") : "Refused"}</em>
              </li>
            ))}
          </ul>
        </Face>

        <Face shown={step === 3}>
          <div className={s.paid}>
            <span className={s.tick}>
              <svg viewBox="0 0 16 16" width="16" height="16">
                <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span>
              <b>
                {amount(COMPARED_AMOUNT)} {OUT} received
              </b>
              <small>Exactly the invoice, in one transaction.</small>
            </span>
          </div>
          <dl className={s.rows}>
            <div>
              <dt>Payer spent</dt>
              <dd>
                {cost(used.quote!.amount_in)} {PAY}
              </dd>
            </div>
            <div>
              <dt>Route</dt>
              <dd>{venue(used.label)}</dd>
            </div>
            <div>
              <dt>Back to the payer</dt>
              <dd>
                {amount(limit - used.quote!.amount_in)} {PAY}
              </dd>
            </div>
          </dl>
        </Face>
      </div>
    </div>
  );
}

function Face({ shown, children }: { shown: boolean; children: React.ReactNode }) {
  return (
    <div className={s.face} data-shown={shown || undefined}>
      {children}
    </div>
  );
}

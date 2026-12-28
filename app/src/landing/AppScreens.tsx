import { useLayoutEffect, useRef } from "react";
import { gsap } from "../effects/motion";
import { MAX_DEVIATION_PCT } from "../lib/market";
import { Screen } from "./Screens";
import s from "./AppScreens.module.css";

const STEPS = [
  {
    tone: "lemon",
    tag: "Simple",
    icon: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
    title: "Send a link in your currency.",
    note: "Set the amount in EURC or USDC and share the link or its QR code. Once it's sent, the amount can't change.",
  },
  {
    tone: "baby",
    tag: "Flexible",
    icon: "M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm0 0 2-3h10l2 3M16 13h.01",
    title: "They pay with what they hold.",
    note: "USDC, EURC or XLM. Before signing, they see what the payment takes and the most it can.",
  },
  {
    tone: "sky",
    tag: "Fair",
    icon: "M3 16h18M7 16V9M12 16V5M17 16v-4",
    title: "Every route is checked.",
    note: `Each exchange is priced against Reflector's market rate. A route more than ${MAX_DEVIATION_PCT}% over is refused.`,
  },
  {
    tone: "mint",
    tag: "Exact",
    icon: "M5 12.5l4.5 4.5L19 7.5",
    title: "Paid in one transaction.",
    note: "You receive the invoice to the cent. Whatever the payer set aside but didn't need goes straight back.",
  },
] as const;

const PATHS = ["/links", "/pay/46", "/pay/46", "/pay/46"];

const OPEN = 340;
const SHUT = 68;

function Icon({ d }: { d: string }) {
  return (
    <svg className={s.icon} viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A browser window with the address bar, as Onpar runs: in the merchant's browser and on the payer's checkout page. */
function Browser({ path, children }: { path: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={s.browser}>
      <div className={s.chrome} aria-hidden="true">
        <span className={s.lights}>
          <i />
          <i />
          <i />
        </span>
        <span className={s.address}>
          <svg viewBox="0 0 16 16" width="12" height="12">
            <path d="M4.5 7V5.5a3.5 3.5 0 0 1 7 0V7M3.5 7h9v6.5h-9z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          {location.host}
          {path}
        </span>
      </div>
      <div className={s.view}>{children}</div>
    </div>
  );
}

/** The address bar's path follows the screens: the merchant's links page, then the checkout. */
function Paths() {
  return (
    <span className={s.paths}>
      <span data-path>{PATHS[0]}</span>
      <span data-path>{PATHS[1]}</span>
    </span>
  );
}

/** A payment from link to receipt in a browser window held still while the page scrolls past it. */
export function AppScreens() {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", () => {
      const cards = gsap.utils.toArray<HTMLElement>("[data-card]", el);
      const notes = gsap.utils.toArray<HTMLElement>("[data-note]", el);
      const screens = gsap.utils.toArray<HTMLElement>("[data-screen]", el);
      const vh = innerHeight;

      gsap.set(cards, { autoAlpha: 0, height: OPEN });
      gsap.set(notes, { autoAlpha: 0 });
      const paths = gsap.utils.toArray<HTMLElement>("[data-path]", el);
      gsap.set(screens.slice(1), { yPercent: 100 });
      gsap.set(paths[1], { autoAlpha: 0, y: 8 });

      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        scrollTrigger: { trigger: el, start: "top top", end: `+=${vh * 3.8}`, scrub: 1, pin: el.querySelector("[data-stage]") },
      });
      tl.fromTo(el, { backgroundColor: "#f9faf9" }, { backgroundColor: "#f1f2f1", duration: 0.6, ease: "power1.inOut" }, 0);

      STEPS.forEach((_, k) => {
        const at = 0.4 + k * 2;
        tl.fromTo(cards[k], { y: vh / 2, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.1 }, at).fromTo(
          notes[k],
          { y: vh * 0.4, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 1.2 },
          at,
        );
        if (k === 0) return;
        if (k === 1) tl.to(paths[0], { autoAlpha: 0, y: -8, duration: 0.4 }, at).to(paths[1], { autoAlpha: 1, y: 0, duration: 0.4 }, at + 0.2);
        tl.to(cards[k - 1], { height: SHUT, duration: 1, ease: "power2.inOut" }, at)
          .to(cards[k - 1].querySelector("h3"), { y: -24, autoAlpha: 0, duration: 0.5, ease: "power1.inOut" }, at)
          .to(notes[k - 1], { y: -vh * 0.4, autoAlpha: 0, duration: 1, ease: "power1.inOut" }, at - 0.1)
          .to(screens[k - 1], { yPercent: -18, autoAlpha: 0, filter: "blur(6px)", duration: 0.9, ease: "power2.inOut" }, at)
          .to(screens[k], { yPercent: 0, duration: 0.9, ease: "power2.inOut" }, at);
      });
      tl.to({}, { duration: 1 });
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={root} id="how" className={s.how} aria-labelledby="how-title">
      <h2 id="how-title" className={s.sr}>
        How a payment works
      </h2>

      <div className={s.stage} data-stage>
        <ol className={s.cards}>
          {STEPS.map((x) => (
            <li key={x.tag} className={s.card} data-tone={x.tone} data-card>
              <span className={s.tag}>{x.tag}</span>
              <Icon d={x.icon} />
              <h3>{x.title}</h3>
            </li>
          ))}
        </ol>

        <Browser path={<Paths />}>
          <div className={s.screens}>
            {STEPS.map((x, i) => (
              <div key={x.tag} className={s.screen} data-screen>
                <Screen step={i} />
              </div>
            ))}
          </div>
        </Browser>

        <div className={s.notes}>
          {STEPS.map((x) => (
            <p key={x.tag} className={s.note} data-note>
              {x.note}
            </p>
          ))}
        </div>
      </div>

      {/* Small screens and reduced motion get the same steps as a plain list. */}
      <ol className={s.list}>
        {STEPS.map((x, i) => (
          <li key={x.tag} className={s.item}>
            <div className={s.card} data-tone={x.tone}>
              <span className={s.tag}>{x.tag}</span>
              <Icon d={x.icon} />
              <h3>{x.title}</h3>
            </div>
            <p className={s.itemNote}>{x.note}</p>
            <Browser path={PATHS[i]}>
              <Screen step={i} />
            </Browser>
          </li>
        ))}
      </ol>
    </section>
  );
}

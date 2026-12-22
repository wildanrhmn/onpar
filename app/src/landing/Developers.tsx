import { useLayoutEffect, useRef } from "react";
import { COMPARED_AMOUNT } from "../lib/market";
import { snapshotCheck } from "../lib/snapshot";
import { gsap, reduceMotion } from "../effects/motion";
import { overMarket, signed } from "./scale";
import p from "./panel.module.css";
import s from "./Developers.module.css";

// The worked example: a 1,000 EURC invoice paid with USDC, at the prices recorded on 22 Dec.
const check = snapshotCheck("EURC", "USDC", COMPARED_AMOUNT)!;
const fair = check.routes.find((r) => r.label === "Aquarius concentrated")!.quote!;
const unfair = check.routes.find((r) => r.label === "Soroswap")!.quote!;

// 1070_9219472n reads as 1,070.9219472: whole units, then the 7 decimals.
const lit = (v: bigint) => {
  const t = v.toString().padStart(8, "0");
  return `${t.slice(0, -7)}_${t.slice(-7)}n`;
};

type Sheet = {
  file: string;
  title: string;
  caption: string;
  lines: string[];
  mark: number; // the line that matters
  tone: "plain" | "fair" | "over";
  returns: string;
  meaning: string;
};

const SHEETS: Sheet[] = [
  {
    file: "create.ts",
    title: "Create an invoice",
    caption: "In the currency the merchant keeps.",
    lines: ["await onpar.create_invoice({", "  merchant,", "  token: EURC,", "  amount: 1000_0000000n,", '  reference: "ORDER-2045",', "});"],
    mark: 3,
    tone: "plain",
    returns: "46n",
    meaning: "Invoice 0046, open",
  },
  {
    file: "quote.ts",
    title: "Quote a route",
    caption: "Priced against the market first.",
    lines: ["await onpar.quote({", "  id: 46n,", "  token_in: USDC,", "  venue: AQUARIUS,", "});"],
    mark: 3,
    tone: "fair",
    returns: `amount_in: ${lit(fair.amount_in)}`,
    meaning: `${signed(fair.deviation_bps)} against the market`,
  },
  {
    file: "pay.ts",
    title: "Pay, or be refused",
    caption: "Too far over the market and it fails.",
    lines: ["await onpar.pay({", "  id: 46n,", "  token_in: USDC,", "  venue: SOROSWAP,", "  max_in,", "});"],
    mark: 3,
    tone: "over",
    returns: "Error(Contract, #8)",
    meaning: overMarket(unfair),
  },
];

// A small highlighter for the few shapes these snippets use.
const TOKEN = /(\/\/.*)|("[^"]*")|(\b\d[\d_]*n?\b)|(\bawait\b)|(\b[a-z_]+(?=:))|(\b[A-Z][A-Z_]+\b)/g;
const KIND = ["com", "str", "num", "key", "prop", "const"];
function highlight(code: string) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    if (m.index > last) out.push(code.slice(last, m.index));
    const kind = KIND[m.slice(1).findIndex((g) => g !== undefined)];
    out.push(
      <span key={m.index} className={s[kind]}>
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  out.push(code.slice(last));
  return out;
}

/** For developers: the three calls, side by side, each with what it gives back. */
export function Developers() {
  const root = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-rise]", {
        y: 24,
        opacity: 0,
        duration: 0.8,
        stagger: 0.08,
        ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 75%", once: true },
      });
      gsap
        .timeline({ scrollTrigger: { trigger: "[data-sheets]", start: "top 75%", once: true }, defaults: { ease: "expo.out" } })
        .from("[data-sheet]", { y: 40, opacity: 0, duration: 0.9, stagger: 0.1 })
        .from("[data-mark]", { scaleX: 0, duration: 0.6, stagger: 0.12, ease: "power3.inOut" }, 0.35)
        .from("[data-returns]", { y: 10, opacity: 0, duration: 0.5, stagger: 0.12 }, 0.55);
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="developers" className={p.panel} aria-labelledby="developers-title">
      <div className={p.inner}>
        <header className={s.head}>
          <h2 id="developers-title" className={p.h2} data-rise>
            Three calls. <span className={p.dim}>The check is built in.</span>
          </h2>
          <p className={p.lead} data-rise>
            Create, quote and pay from any Stellar SDK.
          </p>
        </header>

        <ol className={s.sheets} data-sheets>
          {SHEETS.map((sh) => (
            <li key={sh.file} className={s.item}>
              <div className={s.well} data-sheet>
                <div className={s.sheet} data-tone={sh.tone}>
                  <span className={s.file}>{sh.file}</span>
                  <pre className={s.code}>
                    <code>
                      {sh.lines.map((line, i) => (
                        <span key={i} className={s.line} data-on={i === sh.mark || undefined}>
                          {i === sh.mark && <i className={s.mark} data-mark aria-hidden="true" />}
                          <span className={s.no}>{i + 1}</span>
                          {highlight(line)}
                        </span>
                      ))}
                    </code>
                  </pre>
                  <div className={s.returns} data-returns>
                    <code>{sh.returns}</code>
                    <span>{sh.meaning}</span>
                  </div>
                </div>
              </div>
              <h3 className={s.title}>{sh.title}</h3>
              <p className={s.caption}>{sh.caption}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

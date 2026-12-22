import { useEffect, useLayoutEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { money } from "../lib/format";
import { COMPARED_AMOUNT } from "../lib/market";
import { bestRoute } from "../lib/onpar";
import { snapshotCheck } from "../lib/snapshot";
import type { MainnetSymbol } from "../config/mainnet";
import { gsap, reduceMotion } from "../effects/motion";
import { TokenIcon } from "../ui/TokenChip";
import { asked } from "./scale";
import p from "./panel.module.css";
import s from "./Merchants.module.css";

const AMOUNT = money(COMPARED_AMOUNT, 7, { max: 2, min: 2 });
const LINK_PATH = "/pay/46";
const TWO_DP = { minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

// Earlier EURC invoices, each paid in a different currency at the cheapest fair route from the 22 Dec prices.
const PAID: { id: string; pay: MainnetSymbol }[] = [
  { id: "0045", pay: "XLM" },
  { id: "0044", pay: "USDC" },
  { id: "0043", pay: "EURC" },
];
function paidWith(pay: MainnetSymbol): string {
  if (pay === "EURC") return AMOUNT;
  const best = bestRoute(snapshotCheck("EURC", pay, COMPARED_AMOUNT)?.routes ?? []);
  return best?.quote ? asked(best.quote.amount_in).toLocaleString("en-US", TWO_DP) : "";
}

/** What a merchant sees: the link they share, and every payment landing as the exact invoice. */
export function Merchants() {
  const root = useRef<HTMLElement>(null);
  const [qr, setQr] = useState("");

  useEffect(() => {
    QRCode.toString(`${location.origin}${LINK_PATH}`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f1412", light: "#0000" } }).then(
      setQr,
      console.error, // the card still reads without its QR code
    );
  }, []);

  // Starts as the cards come into view and is done in about a second: the link is made, then
  // each payment lands as the same amount.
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

      const due = el.querySelector("[data-due]")!;
      const n = { v: 0 };
      gsap
        .timeline({ scrollTrigger: { trigger: "[data-stage]", start: "top 75%", once: true }, defaults: { ease: "expo.out" } })
        .from("[data-card]", { y: 40, opacity: 0, duration: 0.9, stagger: 0.12 })
        .to(n, { v: 1000, duration: 0.9, ease: "power3.out", onUpdate: () => (due.textContent = n.v.toLocaleString("en-US", TWO_DP)) }, 0.1)
        .fromTo("[data-qr]", { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.7, ease: "power2.inOut" }, 0.25)
        .from("[data-row]", { x: -16, opacity: 0, duration: 0.6, stagger: 0.09 }, 0.3)
        .from("[data-got]", { scale: 0.9, opacity: 0, transformOrigin: "right center", duration: 0.5, stagger: 0.09, ease: "back.out(2)" }, 0.5)
        .from("[data-sum]", { opacity: 0, duration: 0.4 }, 0.8);
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="merchants" className={p.panel} aria-labelledby="merchants-title">
      <div className={p.inner}>
        <header className={s.head}>
          <h2 id="merchants-title" className={p.h2} data-rise>
            Bill in the currency you keep. <span className={p.dim}>Receive exactly that.</span>
          </h2>
          <p className={p.lead} data-rise>
            Customers pay in USDC, EURC or XLM. You get the invoice amount, to the cent.
          </p>
        </header>

        <div className={s.stage} data-stage aria-hidden="true">
          <div className={`${s.card} ${s.link}`} data-card>
            <div className={s.top}>
              <span>Invoice 0046</span>
              <span className={s.open}>Open</span>
            </div>
            <span className={s.label}>Amount due</span>
            <div className={s.due}>
              <span data-due>{AMOUNT}</span>
              <span className={s.cur}>
                <TokenIcon symbol="EURC" size={22} />
                EURC
              </span>
            </div>
            <div className={s.share}>
              <div className={s.qr} data-qr dangerouslySetInnerHTML={{ __html: qr }} />
              <div className={s.shareText}>
                <span className={s.label}>Payment link</span>
                <span className={s.url}>
                  {location.host}
                  {LINK_PATH}
                </span>
                <span className={s.note}>Expires in 7 days</span>
              </div>
            </div>
            <div className={s.accepts}>
              <span>Customer can pay with</span>
              <span className={s.tokens}>
                {(["USDC", "EURC", "XLM"] as const).map((t) => (
                  <span key={t}>
                    <TokenIcon symbol={t} size={18} />
                    {t}
                  </span>
                ))}
              </span>
            </div>
          </div>

          <div className={`${s.card} ${s.ledger}`} data-card>
            <div className={s.top}>
              <span>Paid invoices</span>
            </div>
            <div className={s.cols}>
              <span>Customer paid</span>
              <span>You received</span>
            </div>
            <ul className={s.rows}>
              {PAID.map((r) => (
                <li key={r.id} className={s.row} data-row>
                  <span className={s.paid}>
                    <TokenIcon symbol={r.pay} size={22} />
                    <span>
                      <b>
                        {paidWith(r.pay)} <small>{r.pay}</small>
                      </b>
                      <small>Invoice {r.id}</small>
                    </span>
                  </span>
                  <svg className={s.arrow} viewBox="0 0 24 12" width="24" height="12">
                    <path d="M0 6h22M17 1l5 5-5 5" />
                  </svg>
                  <span className={s.got} data-got>
                    {AMOUNT} <small>EURC</small>
                  </span>
                </li>
              ))}
            </ul>
            <div className={s.sum} data-sum>
              <span>Kept by Onpar</span>
              <span className={s.zero}>0.00 EURC</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

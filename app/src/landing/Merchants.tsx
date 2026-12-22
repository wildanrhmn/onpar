import { useEffect, useLayoutEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { money } from "../lib/format";
import { COMPARED_AMOUNT } from "../lib/market";
import { bestRoute } from "../lib/onpar";
import { snapshotCheck } from "../lib/snapshot";
import type { MainnetSymbol } from "../config/mainnet";
import { gsap, reduceMotion } from "../effects/motion";
import { PillLink } from "../ui/Pill";
import { TokenIcon } from "../ui/TokenChip";
import { asked } from "./scale";
import p from "./panel.module.css";
import s from "./Merchants.module.css";

const AMOUNT = money(COMPARED_AMOUNT, 7, { max: 2, min: 2 });
const EXPIRY = ["1 hour", "1 day", "1 week", "Never"];
const LINK_PATH = "/pay/46";

// Older links, settled at the cheapest fair route from the 22 Dec prices.
const PAID: { id: string; out: MainnetSymbol; pay: MainnetSymbol }[] = [
  { id: "0045", out: "EURC", pay: "XLM" },
  { id: "0044", out: "USDC", pay: "EURC" },
  { id: "0043", out: "USDC", pay: "XLM" },
];
const paidWith = (out: MainnetSymbol, pay: MainnetSymbol) =>
  bestRoute(snapshotCheck(out, pay, COMPARED_AMOUNT)?.routes ?? [])?.quote?.amount_in ?? null;

/** What a merchant works with: make a link, share it, and see each payment land as the exact invoice. */
export function Merchants() {
  const root = useRef<HTMLElement>(null);
  const [qr, setQr] = useState("");

  useEffect(() => {
    QRCode.toString(`${location.origin}${LINK_PATH}`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f1412", light: "#0000" } }).then(
      setQr,
      console.error, // the card still reads without its QR code
    );
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-rise]", {
        y: 28,
        opacity: 0,
        duration: 0.9,
        stagger: 0.08,
        ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 75%", once: true },
      });

      const amount = el.querySelector("[data-amount]")!;
      const n = { v: 0 };
      const tl = gsap.timeline({ scrollTrigger: { trigger: "[data-stage]", start: "top 70%", once: true } });
      tl.from("[data-card]", { y: 24, opacity: 0, duration: 0.8, stagger: 0.1, ease: "expo.out" })
        .to(
          n,
          {
            v: Number(COMPARED_AMOUNT / 10_000_000n),
            duration: 0.9,
            ease: "power2.out",
            onUpdate: () => (amount.textContent = n.v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })),
          },
          0.3,
        )
        .fromTo("[data-thumb]", { xPercent: -100 }, { xPercent: 0, duration: 0.5, ease: "power3.inOut" }, 0.9)
        .to("[data-create]", { scale: 0.96, duration: 0.12, yoyo: true, repeat: 1, ease: "power1.inOut" }, 1.4)
        .fromTo("[data-qr]", { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.8, ease: "power2.inOut" }, 1.6)
        .from("[data-share-line]", { opacity: 0, y: 6, duration: 0.4, stagger: 0.08 }, 1.9)
        .from("[data-row]", { opacity: 0, y: -10, duration: 0.5, stagger: 0.12, ease: "power3.out" }, 2.1)
        .from("[data-got]", { opacity: 0, scale: 0.85, duration: 0.4, stagger: 0.12, ease: "back.out(2)" }, 2.5)
        .fromTo("[data-tick]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.3, stagger: 0.12 }, 2.6);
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
          <div data-rise>
            <p className={p.lead}>
              Customers pay in USDC, EURC or XLM. Whatever they choose, the payment lands in your wallet in your currency, to the
              last cent of the invoice.
            </p>
            <PillLink to="/links" className={s.cta}>
              Create a payment link
            </PillLink>
          </div>
        </header>

        <div className={s.stage} data-stage aria-hidden="true">
          <figure className={s.slot}>
            <div className={s.card} data-card>
              <span className={s.cardTitle}>New payment link</span>
              <span className={s.label}>Amount</span>
              <div className={s.amount}>
                <span data-amount>{AMOUNT}</span>
                <span className={s.chip}>
                  <TokenIcon symbol="EURC" size={20} />
                  EURC
                </span>
              </div>
              <span className={s.label}>Reference</span>
              <div className={s.field}>ORDER-2045</div>
              <span className={s.label}>Link expires after</span>
              <div className={s.segments}>
                <span className={s.thumb} data-thumb />
                {EXPIRY.map((e) => (
                  <span key={e} data-on={e === "1 week" || undefined}>
                    {e}
                  </span>
                ))}
              </div>
              <span className={s.create} data-create>
                Create payment link
              </span>
            </div>
            <figcaption>No account to open. Connect a Stellar wallet and make a link.</figcaption>
          </figure>

          <figure className={s.slot}>
            <div className={`${s.card} ${s.share}`} data-card>
              <span className={s.cardTitle}>
                Invoice 0046 <em>Open</em>
              </span>
              <div className={s.qr} data-qr dangerouslySetInnerHTML={{ __html: qr }} />
              <span className={s.linkText} data-share-line>
                {location.host}
                {LINK_PATH}
              </span>
              <span className={s.copy} data-share-line>
                Copy link
              </span>
            </div>
            <figcaption>Share the link or its QR code. It expires when you choose, and you can cancel it any time.</figcaption>
          </figure>

          <figure className={`${s.slot} ${s.wide}`}>
            <div className={s.card} data-card>
              <span className={s.cardTitle}>
                Your links <small>3 paid · 1 open</small>
              </span>
              <ul className={s.rows}>
                <li className={s.row} data-row>
                  <span>
                    <b>
                      {AMOUNT} <small>EURC</small>
                    </b>
                    <small>0046 · ORDER-2045</small>
                  </span>
                  <span className={s.waiting}>Waiting for payment</span>
                </li>
                {PAID.map((r) => {
                  const paid = paidWith(r.out, r.pay);
                  return (
                    <li key={r.id} className={s.row} data-row>
                      <span>
                        <b>
                          {AMOUNT} <small>{r.out}</small>
                        </b>
                        <small className={s.paidWith}>
                          {r.id} · paid with <TokenIcon symbol={r.pay} size={14} />
                          {paid === null ? "" : asked(paid).toLocaleString("en-US", { minimumFractionDigits: 2 })} {r.pay}
                        </small>
                      </span>
                      <span className={s.got} data-got>
                        <svg viewBox="0 0 16 16" width="14" height="14">
                          <path data-tick d="M3.5 8.5l3 3 6-7" pathLength={1} />
                        </svg>
                        {AMOUNT} {r.out}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <figcaption>Every payment arrives as the invoice amount, whatever it was paid with. Onpar takes no cut.</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

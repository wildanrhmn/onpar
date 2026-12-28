import QRCode from "qrcode";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { money } from "../lib/format";
import { COMPARED_AMOUNT } from "../lib/market";
import { gsap, reduceMotion } from "../effects/motion";
import { TokenIcon } from "../ui/TokenChip";
import { Eyebrow } from "./Eyebrow";
import s from "./Stack.module.css";

const AMOUNT = money(COMPARED_AMOUNT, 7, { max: 2, min: 2 });
const LINK = "/pay/46";

const CODE = [
  ["await ", "onpar", ".pay({"],
  ["  id: ", "46n", ","],
  ["  token_in: ", "USDC", ","],
  ["  venue: ", "SOROSWAP", ","],
  ["  max_in,"],
  ["});"],
];

/** For merchants and developers: three cards that stack as the page scrolls. */
export function Stack() {
  const root = useRef<HTMLElement>(null);
  const [qr, setQr] = useState("");

  useEffect(() => {
    QRCode.toString(`${location.origin}${LINK}`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f0f0f", light: "#0000" } }).then(setQr, () => {});
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-head]", { y: 60, autoAlpha: 0, duration: 1, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 80%", once: true } });
      gsap.utils.toArray<HTMLElement>("[data-card]", el).forEach((card) => {
        gsap
          .timeline({ scrollTrigger: { trigger: card, start: "top 92%", once: true } })
          .fromTo(card, { y: "12rem", scale: 0.9 }, { y: 0, scale: 1, duration: 1.1, ease: "power3.out" }, 0)
          .from(card.querySelectorAll("[data-art] > *"), { y: 60, autoAlpha: 0, duration: 1, stagger: 0.08, ease: "power3.out" }, 0.25);
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={root} id="merchants" className={s.section} aria-label="For merchants and developers">
      <header className={s.head}>
        <Eyebrow>For merchants and developers</Eyebrow>
        <h2 className={s.title} data-head>
          Simple to sell with.
          <br />
          Simple to build on.
        </h2>
      </header>

      <article className={s.card} style={{ "--i": 0 } as React.CSSProperties} data-card>
        <div className={s.copy}>
          <h3>Bill in the currency you keep.</h3>
          <p>Customers pay in USDC, EURC or XLM. You receive the invoice amount, to the cent, whatever they paid with.</p>
        </div>
        <div className={`${s.art} ${s.coins}`} data-art aria-hidden="true">
          {["XLM", "USDC", "EURC"].map((t) => (
            <span key={t} className={s.coin}>
              <TokenIcon symbol={t} size={150} />
            </span>
          ))}
        </div>
      </article>

      <article className={s.card} style={{ "--i": 1 } as React.CSSProperties} data-card>
        <div className={s.copy}>
          <h3>Share a link or a QR code.</h3>
          <p>Each link carries a fixed amount, your reference and an expiry. The customer needs nothing but a Stellar wallet.</p>
        </div>
        <div className={`${s.art} ${s.link}`} data-art aria-hidden="true">
          <div className={s.invoice}>
            <span className={s.qr} dangerouslySetInnerHTML={{ __html: qr }} />
            <div>
              <small>Invoice 0046</small>
              <b>
                <TokenIcon symbol="EURC" size={26} /> {AMOUNT} EURC
              </b>
              <small>Expires in 7 days</small>
            </div>
          </div>
          <span className={s.copied}>Link copied</span>
        </div>
      </article>

      <article className={s.card} style={{ "--i": 2 } as React.CSSProperties} data-card id="developers">
        <div className={s.copy}>
          <h3>Three calls. The check is built in.</h3>
          <p>Create, quote and pay from any Stellar SDK. A route too far over the market fails before any money moves.</p>
        </div>
        <div className={`${s.art} ${s.code}`} data-art aria-hidden="true">
          <pre className={s.sheet}>
            <span className={s.file}>pay.ts</span>
            {CODE.map((line, i) => (
              <span key={i} className={s.ln} data-mark={i === 3 || undefined}>
                <i>{i + 1}</i>
                {line.map((t, j) => (
                  <span key={j} className={j === 1 ? s.val : undefined}>
                    {t}
                  </span>
                ))}
              </span>
            ))}
          </pre>
          <span className={s.error}>Error(Contract, #8) · 15.52% over market</span>
        </div>
      </article>
    </section>
  );
}

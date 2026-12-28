import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { withBuffer } from "../lib/amount";
import { money } from "../lib/format";
import { COMPARED_AMOUNT, MAX_DEVIATION_PCT } from "../lib/market";
import { bestRoute, SLIPPAGE_BPS } from "../lib/onpar";
import { snapshotCheck } from "../lib/snapshot";
import { TokenIcon } from "../ui/TokenChip";
import { ParScale } from "./ParScale";
import { signed } from "./scale";
import s from "./Screens.module.css";

// The worked example is a real payment priced on 22 Dec: invoice 0046 for 1,000 EURC, paid with USDC.
const OUT = "EURC";
const PAY = "USDC";
const check = snapshotCheck(OUT, PAY, COMPARED_AMOUNT)!;
const routes = check.routes.filter((r) => r.quote);
const used = bestRoute(routes)!;
const limit = withBuffer(used.quote!.amount_in, SLIPPAGE_BPS);
const inXlm = snapshotCheck(OUT, "XLM", COMPARED_AMOUNT)!.fair;

const amount = (units: bigint) => money(units, 7, { max: 2, min: 2 });
// What the payer pays rounds up, as in checkout.
const cost = (units: bigint) => money(units, 7, { max: 2, min: 2, roundUp: true });
const BILL = `${amount(COMPARED_AMOUNT)} ${OUT}`;
const MERCHANT = "GCQX…7HMA";

/** The app's own screens at each step of one payment, as the browser shows them. */
export function Screen({ step }: { step: number }) {
  if (step === 0) return <LinkScreen />;
  return (
    <div className={s.screen}>
      <header className={s.head}>
        <small>{step === 3 ? "Invoice 0046 · Paid 22 Dec" : "Invoice 0046 · ORDER-2041"}</small>
        <h4>
          {step === 3 ? `${BILL} paid.` : `Pay ${BILL}`} <span>to {MERCHANT}.</span>
        </h4>
      </header>
      {step === 1 && <PayCard />}
      {step === 2 && <RouteCard />}
      {step === 3 && <ReceiptCard />}
    </div>
  );
}

function LinkScreen() {
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toString(`${location.origin}/pay/46`, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f0f0f", light: "#0000" } }).then(
      setQr,
      () => {},
    );
  }, []);
  const options = [
    { t: PAY, v: check.fair },
    { t: OUT, v: COMPARED_AMOUNT },
    { t: "XLM", v: inXlm },
  ];
  return (
    <div className={s.screen}>
      <header className={s.head}>
        <small>Payment links</small>
        <h4>
          Link ready. <span>Share it anywhere.</span>
        </h4>
      </header>
      <div className={s.card}>
        <div className={s.bill}>
          <b>{amount(COMPARED_AMOUNT)}</b>
          <span>
            <TokenIcon symbol={OUT} size={22} />
            {OUT}
          </span>
        </div>
        <p className={s.meta}>ORDER-2041 · Due 4 Jan</p>
        <div className={s.split}>
          <div>
            <span className={s.caption}>They can pay with</span>
            <ul className={s.options}>
              {options.map((o) => (
                <li key={o.t}>
                  <TokenIcon symbol={o.t} size={18} />
                  {o.t}
                  <b>≈ {cost(o.v)}</b>
                </li>
              ))}
            </ul>
          </div>
          <div className={s.share}>
            <span className={s.qr} dangerouslySetInnerHTML={{ __html: qr }} />
            <span className={s.copy}>Copy link</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function PayCard() {
  return (
    <div className={s.card}>
      <div className={s.leg}>
        <small>You pay</small>
        <div>
          <b>{cost(used.quote!.amount_in)}</b>
          <span className={s.pick}>
            <TokenIcon symbol={PAY} size={20} />
            {PAY} <i aria-hidden="true">▾</i>
          </span>
        </div>
        <small>
          Fair price {cost(used.quote!.fair_in)} · {signed(used.quote!.deviation_bps)} · at most {cost(limit)}
        </small>
      </div>
      <div className={s.leg}>
        <small>They receive</small>
        <div>
          <b>{amount(COMPARED_AMOUNT)}</b>
          <span className={s.pick}>
            <TokenIcon symbol={OUT} size={20} />
            {OUT}
          </span>
        </div>
        <small>Exactly this, whichever route you take</small>
      </div>
      <span className={s.button}>
        Pay {cost(used.quote!.amount_in)} {PAY}
      </span>
    </div>
  );
}

function RouteCard() {
  return (
    <div className={s.card}>
      <div className={s.routesHead}>
        <span>Routes</span>
        <span>Market price {cost(check.fair)} {PAY}</span>
      </div>
      <ParScale className={s.scale} routes={routes} ready />
      <ul className={s.routes}>
        {routes.map((r) => {
          const q = r.quote!;
          const state = !q.within_guard ? "refused" : r === used ? "used" : "fair";
          return (
            <li key={r.venue} data-state={state}>
              <span>{r.label}</span>
              <b>{cost(q.amount_in)}</b>
              <i>{signed(q.deviation_bps)}</i>
              <em>{state === "refused" ? `Over ${MAX_DEVIATION_PCT}%` : state === "used" ? "Cheapest fair" : "Fair"}</em>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReceiptCard() {
  const rows: [string, string][] = [
    ["Paid with", `${cost(used.quote!.amount_in)} ${PAY}`],
    ["Fair price at the time", `${cost(used.quote!.fair_in)} ${PAY}`],
    ["Route", used.label],
    ["Returned to you", `${amount(limit - used.quote!.amount_in)} ${PAY}`],
  ];
  return (
    <div className={s.card}>
      <div className={s.settled}>
        <span className={s.tick} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20">
            <path d="M5 12.5 10 17 19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span>
          <b>Payment settled</b>
          <small>The merchant received exactly {BILL}.</small>
        </span>
      </div>
      <dl className={s.rows}>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <span className={s.proof}>View the transaction ↗</span>
    </div>
  );
}

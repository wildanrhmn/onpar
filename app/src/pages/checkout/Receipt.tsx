import { explorerTx, tokenByContract, venueByAddress, type Token } from "../../config/testnet";
import { PageHead } from "../../components/PageHead";
import { ParScale } from "../../landing/ParScale";
import { day, invoiceNumber, money, shortAddress, signedPercent } from "../../lib/format";
import { amountOf } from "../../lib/invoice";
import type { Invoice, Payment, RouteQuote } from "../../lib/onpar";
import f from "../../ui/frame.module.css";
import { Tick } from "./PayCard";
import s from "./Checkout.module.css";

export type Refund = { units: bigint; token: Token };

type Props = {
  id: bigint;
  invoice: Invoice;
  payment: Payment;
  /** Known only right after paying in this tab. */
  refund: Refund | null;
  hash: string | null;
  maxDeviationBps: number;
};

/** What was paid, how, and where it landed against the market, from the payment record the contract kept. */
export function Receipt({ id, invoice, payment, refund, hash, maxDeviationBps }: Props) {
  const inTok = tokenByContract(payment.token_in);
  const paid = (units: bigint) => (inTok ? `${money(units, inTok.decimals, { max: 7 })} ${inTok.symbol}` : "—");
  const route = payment.venue ? (venueByAddress(payment.venue)?.label ?? "Exchange") : "Direct transfer";
  const rows: [string, string][] = [
    ["Paid with", paid(payment.amount_in)],
    ["Fair price at the time", paid(payment.fair_in)],
    ["Route", route],
  ];
  if (refund && refund.units > 0n) rows.push(["Returned to you", `${money(refund.units, refund.token.decimals, { max: 7 })} ${refund.token.symbol}`]);
  if (invoice.reference) rows.push(["Reference", invoice.reference]);
  rows.push(["Paid by", shortAddress(payment.payer)]);

  // The payment as one point on the par scale: what it cost against the fair amount.
  const deviation = payment.fair_in > 0n ? Number(((payment.amount_in - payment.fair_in) * 10_000n) / payment.fair_in) : 0;
  const point: RouteQuote = {
    venue: payment.venue ?? "direct",
    label: route,
    quote: { amount_in: payment.amount_in, fair_in: payment.fair_in, deviation_bps: BigInt(deviation), oldest_price_at: 0n, within_guard: true },
  };

  return (
    <>
      <PageHead
        kicker={`Invoice ${invoiceNumber(id)} · Paid ${day(payment.paid_at)}`}
        title={`${amountOf(invoice)} paid.`}
        dim={`to ${shortAddress(invoice.merchant)}.`}
        lead="Checked against the market rate when it was paid. This is the record the contract kept."
      />
      <div className={f.builder} data-builder>
        <div className={s.side}>
          <div className={s.paidMark}>
            <span className={s.tickMark} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22">
                <path d="M5 12.5 10 17 19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <p className={s.paidTitle}>Payment settled</p>
              <p className={s.paidSub}>The merchant received exactly {amountOf(invoice)}.</p>
            </div>
          </div>
          <dl className={s.rows}>
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {hash && (
            <a className={s.proof} href={explorerTx(hash)} target="_blank" rel="noreferrer">
              View the transaction <span aria-hidden="true">↗</span>
            </a>
          )}
        </div>

        <aside className={f.pane} aria-label="How it was checked">
          <div className={f.paneHead}>
            <span>How it was checked</span>
            <span>Limit +{maxDeviationBps / 100}%</span>
          </div>
          <div className={s.check}>
            <ParScale className={s.scale} routes={[point]} ready />
            <p className={s.verdict}>
              <b>{signedPercent(BigInt(deviation))}</b> against Reflector's market price, through {route === "Direct transfer" ? "a direct transfer" : route}.
              Anything over +{maxDeviationBps / 100}% would have been refused.
            </p>
          </div>
          <ul className={s.guard}>
            <li>
              <Tick />
              One transaction: the swap, the payment and any refund.
            </li>
            <li>
              <Tick />
              Onpar held nothing at any point.
            </li>
          </ul>
        </aside>
      </div>
    </>
  );
}

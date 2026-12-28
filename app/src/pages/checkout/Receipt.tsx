import { explorerTx, tokenByContract, venueByAddress, type Token } from "../../config/testnet";
import { Head } from "../../components/Intro";
import { day, invoiceNumber, money, shortAddress } from "../../lib/format";
import { amountOf } from "../../lib/invoice";
import type { Invoice, Payment } from "../../lib/onpar";
import c from "../../ui/card.module.css";
import s from "./Checkout.module.css";

export type Refund = { units: bigint; token: Token };

type Props = {
  id: bigint;
  invoice: Invoice;
  payment: Payment;
  /** Known only right after paying in this tab. */
  refund: Refund | null;
  hash: string | null;
};

/** What was paid, how, and at what fair price, from the payment record the contract kept. */
export function Receipt({ id, invoice, payment, refund, hash }: Props) {
  const inTok = tokenByContract(payment.token_in);
  const paid = (units: bigint) => (inTok ? `${money(units, inTok.decimals, { max: 7 })} ${inTok.symbol}` : "—");
  const rows: [string, string][] = [
    ["Paid with", paid(payment.amount_in)],
    ["Fair price at the time", paid(payment.fair_in)],
    ["Route", payment.venue ? (venueByAddress(payment.venue)?.label ?? "Exchange") : "Direct transfer"],
  ];
  if (refund && refund.units > 0n) rows.push(["Returned to you", `${money(refund.units, refund.token.decimals, { max: 7 })} ${refund.token.symbol}`]);
  if (invoice.reference) rows.push(["Reference", invoice.reference]);
  rows.push(["Paid by", shortAddress(payment.payer)]);

  return (
    <>
      <Head kicker={`Invoice ${invoiceNumber(id)} · Paid ${day(payment.paid_at)}`} title={`${amountOf(invoice)} paid.`} dim={`to ${shortAddress(invoice.merchant)}.`} sub="Checked against the market rate when it was paid. This is the record the contract kept." />
      <div className={c.card} data-intro="card">
        <div className={s.paidMark}>
          <span className={s.check} aria-hidden="true">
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
    </>
  );
}

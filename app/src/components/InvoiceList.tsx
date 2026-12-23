import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MAX_DEVIATION_PCT, deviationBps, withinGuard } from "../lib/market";
import { tokenByContract, venueByAddress, type Token } from "../config/testnet";
import { day, invoiceNumber, money } from "../lib/format";
import { friendly } from "../lib/messages";
import { gsap, reduceMotion } from "../effects/motion";
import type { Invoice, Payment, RouteQuote } from "../lib/onpar";
import { ParScale } from "../landing/ParScale";
import { TokenIcon } from "../ui/TokenChip";
import s from "./InvoiceList.module.css";

export type Row = { id: bigint; invoice: Invoice; payment?: Payment };

/** `settle` lists the currencies a link can be billed in; each gets its received total. */
type Props = { rows: Row[]; now: number; settle: Token[]; highlight?: bigint; onCancel: (id: bigint) => Promise<void> };

type Status = "Open" | "Paid" | "Expired" | "Cancelled";

function statusOf(inv: Invoice, now: number): Status {
  if (inv.status.tag === "Open" && inv.expires_at > 0n && Number(inv.expires_at) < now) return "Expired";
  return inv.status.tag;
}

/** A payment as a point on the par scale: what the customer sent against the fair amount. */
function asQuote(id: bigint, p: Payment): RouteQuote {
  return {
    venue: String(id),
    label: `Invoice ${invoiceNumber(id)}`,
    quote: {
      amount_in: p.amount_in,
      fair_in: p.fair_in,
      deviation_bps: deviationBps(p.amount_in, p.fair_in),
      oldest_price_at: p.paid_at,
      within_guard: withinGuard(p.amount_in, p.fair_in),
    },
  };
}

/** "0.64%": how far from market, without the sign; the words around it say which way. */
const gap = (bps: bigint) => `${(Math.abs(Number(bps)) / 100).toFixed(2)}%`;

export function InvoiceList({ rows, now, settle, highlight, onCancel }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const seen = useRef(new Set<string>());
  const [hover, setHover] = useState<string | null>(null);

  // Rows slide in the first time they appear, so a new link lands visibly at the top.
  useLayoutEffect(() => {
    const known = seen.current;
    const fresh = [...(list.current?.children ?? [])].map((li) => (li as HTMLElement).dataset.id!).filter((id) => !known.has(id));
    fresh.forEach((id) => known.add(id));
    if (!fresh.length || reduceMotion()) return;
    const els = fresh.map((id) => list.current!.querySelector(`[data-id="${id}"]`));
    const t = gsap.from(els, { opacity: 0, y: 14, duration: 0.8, stagger: 0.04, ease: "expo.out" });
    return () => {
      // Undo and forget, so a re-run (React strict mode) animates them again instead of leaving them hidden.
      t.revert();
      fresh.forEach((id) => known.delete(id));
    };
  }, [rows]);

  // The summary cards rise once, when the ledger first has rows.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-sum]", { y: 24, opacity: 0, duration: 0.9, stagger: 0.08, ease: "expo.out" });
    }, el);
    return () => ctx.revert();
  }, []);

  const statuses = rows.map((r) => statusOf(r.invoice, now));
  const count = (k: Status) => statuses.filter((x) => x === k).length;
  const paid = rows.filter((r) => r.payment);
  const points = paid.map((r) => asQuote(r.id, r.payment!));
  const worst = points.reduce<bigint | null>((m, p) => (m === null || p.quote!.deviation_bps > m ? p.quote!.deviation_bps : m), null);

  // What the merchant actually received: the invoice amount of every paid link, per currency.
  const received = settle.map((t) => {
    const mine = paid.filter((r) => r.invoice.token === t.contract);
    return { token: t, count: mine.length, total: mine.reduce((sum, r) => sum + r.invoice.amount, 0n) };
  });

  const tally = (["Paid", "Open", "Expired", "Cancelled"] as const).map((k) => [k, count(k)] as const).filter(([, n]) => n > 0);

  return (
    <div ref={root}>
      <div className={s.summary}>
        <section className={s.card} data-sum aria-label="Received">
          <span className={s.cardTitle}>Received</span>
          <ul className={s.totals}>
            {received.map(({ token, total, count }) => (
              <li key={token.contract}>
                <span className={s.total}>
                  {money(total, token.decimals)}
                  <span className={s.sym}>
                    <TokenIcon symbol={token.symbol} size={22} />
                    {token.symbol}
                  </span>
                </span>
                <span className={s.sub}>{count === 1 ? "From 1 paid link" : `From ${count} paid links`}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={s.card} data-sum aria-label="What customers paid against market">
          <span className={s.cardTitle}>What customers paid, against market</span>
          <p className={s.verdict}>
            {worst === null ? (
              "Each payment lands here, next to the market price."
            ) : worst <= 0n ? (
              "Every payment landed at market or under."
            ) : (
              <>Every payment landed at most {gap(worst)} over market.</>
            )}{" "}
            <span>Anything past {MAX_DEVIATION_PCT}% over is refused.</span>
          </p>
          <ParScale className={s.scale} routes={points} ready hover={hover} />
        </section>
      </div>

      <div className={s.tableHead}>
        <span className={s.tally}>
          {rows.length} {rows.length === 1 ? "link" : "links"}
          {tally.map(([k, n]) => (
            <span key={k}>
              {" · "}
              {n} {k.toLowerCase()}
            </span>
          ))}
        </span>
      </div>

      <div className={s.table}>
        <div className={s.cols} aria-hidden="true">
          <span>Amount</span>
          <span>Invoice</span>
          <span>Customer paid</span>
          <span>Status</span>
          <span />
        </div>
        <ul className={s.list} ref={list}>
          {rows.map((r, i) => (
            <InvoiceRow
              key={String(r.id)}
              row={r}
              status={statuses[i]}
              fresh={r.id === highlight}
              onCancel={onCancel}
              onHover={(on) => setHover(on && r.payment ? String(r.id) : null)}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}

type RowProps = { row: Row; status: Status; fresh: boolean; onCancel: Props["onCancel"]; onHover: (on: boolean) => void };

function InvoiceRow({ row, status, fresh, onCancel, onHover }: RowProps) {
  const { id, invoice, payment } = row;
  const t = tokenByContract(invoice.token);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const when =
    status === "Paid" && payment
      ? day(payment.paid_at)
      : status === "Open"
        ? invoice.expires_at > 0n
          ? `Until ${day(invoice.expires_at)}`
          : "No expiry"
        : status === "Expired"
          ? day(invoice.expires_at)
          : "Not payable";

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await onCancel(id);
    } catch (e) {
      console.error(e);
      setError(friendly(e, "The link wasn't cancelled. Try again."));
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  return (
    <li
      className={s.row}
      data-id={String(id)}
      data-fresh={fresh || undefined}
      data-confirm={(status === "Open" && confirm) || undefined}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
      <Link to={`/pay/${id}`} className={s.main} aria-label={`Invoice ${invoiceNumber(id)}`}>
        {t && <TokenIcon symbol={t.symbol} size={28} />}
        <span className={s.amount}>
          {t ? money(invoice.amount, t.decimals) : String(invoice.amount)} <small>{t?.symbol}</small>
        </span>
      </Link>
      <span className={s.invoice}>
        <span>{invoiceNumber(id)}</span>
        <small>{invoice.reference || "No reference"}</small>
      </span>
      <PaidWith invoice={invoice} payment={payment} status={status} />
      <span className={s.state}>
        <span className={s.status} data-status={status}>{status}</span>
        <small>{when}</small>
      </span>
      <span className={s.actions}>
        {status === "Open" && !confirm && (
          <>
            <button type="button" onClick={() => navigator.clipboard.writeText(`${location.origin}/pay/${id}`).then(() => setCopied("yes"), () => setCopied("failed"))} aria-live="polite">
              {copied === "yes" ? "Copied" : copied === "failed" ? "Couldn't copy" : "Copy link"}
            </button>
            <button type="button" onClick={() => setConfirm(true)}>Cancel</button>
          </>
        )}
        {status === "Open" && confirm && (
          <>
            <span className={s.ask}>Cancel this link?</span>
            <button type="button" className={s.danger} onClick={cancel} disabled={busy}>
              {busy ? "Cancelling…" : "Yes, cancel"}
            </button>
            {!busy && <button type="button" onClick={() => setConfirm(false)}>Keep</button>}
          </>
        )}
        {status !== "Open" && (
          <svg className={s.chevron} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M6 3.5 10.5 8 6 12.5" />
          </svg>
        )}
      </span>
      {error && <p className={s.error} role="alert">{error}</p>}
    </li>
  );
}

/** What the customer sent: the currency and amount, and how far from market it was. */
function PaidWith({ invoice, payment, status }: { invoice: Invoice; payment?: Payment; status: Status }) {
  if (!payment) return status === "Open" ? <span className={s.paid} data-none>Not paid yet</span> : <span className={s.paid} data-none data-dash>—</span>;
  const pay = tokenByContract(payment.token_in);
  const direct = payment.token_in === invoice.token;
  const venue = payment.venue ? venueByAddress(payment.venue)?.label : undefined;
  const dev = deviationBps(payment.amount_in, payment.fair_in);
  return (
    <span className={s.paid}>
      <span className={s.paidAmount}>
        {pay && <TokenIcon symbol={pay.symbol} size={18} />}
        {pay ? `${money(payment.amount_in, pay.decimals, { max: 4 })} ${pay.symbol}` : "—"}
      </span>
      <small>
        {direct ? (
          "Direct, no exchange"
        ) : (
          <>
            <b data-under={dev < 0n || undefined}>{gap(dev)}</b> {dev < 0n ? "under" : "over"} market{venue && ` · ${venue}`}
          </>
        )}
      </small>
    </span>
  );
}

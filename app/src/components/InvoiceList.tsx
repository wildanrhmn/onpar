import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { tokenByContract } from "../config/testnet";
import { day, invoiceNumber, money } from "../lib/format";
import { friendly } from "../lib/messages";
import { gsap, reduceMotion } from "../effects/motion";
import type { Invoice, Payment } from "../lib/onpar";
import s from "./InvoiceList.module.css";

export type Row = { id: bigint; invoice: Invoice; payment?: Payment };

type Props = { rows: Row[]; now: number; highlight?: bigint; onCancel: (id: bigint) => Promise<void> };

function statusOf(inv: Invoice, now: number) {
  if (inv.status.tag === "Open" && inv.expires_at > 0n && Number(inv.expires_at) < now) return "Expired";
  return inv.status.tag;
}

export function InvoiceList({ rows, now, highlight, onCancel }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const seen = useRef(new Set<string>());

  // Rows slide in the first time they appear, so a new link lands visibly at the top.
  useLayoutEffect(() => {
    const known = seen.current;
    const fresh = [...(list.current?.children ?? [])].map((li) => (li as HTMLElement).dataset.id!).filter((id) => !known.has(id));
    fresh.forEach((id) => known.add(id));
    if (!fresh.length || reduceMotion()) return;
    const els = fresh.map((id) => list.current!.querySelector(`[data-id="${id}"]`));
    const t = gsap.from(els, { opacity: 0, y: 14, duration: 0.8, stagger: 0.05, ease: "expo.out" });
    return () => {
      // Undo and forget, so a re-run (React strict mode) animates them again instead of leaving them hidden.
      t.revert();
      fresh.forEach((id) => known.delete(id));
    };
  }, [rows]);

  const counts = rows.reduce<Record<string, number>>((acc, r) => {
    const k = statusOf(r.invoice, now);
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <>
      <p className={s.summary}>
        {["Open", "Paid", "Expired", "Cancelled"].filter((k) => counts[k]).map((k) => `${counts[k]} ${k.toLowerCase()}`).join(" · ")}
      </p>
      <ul className={s.list} ref={list}>
        {rows.map((r) => (
          <InvoiceRow key={String(r.id)} row={r} status={statusOf(r.invoice, now)} fresh={r.id === highlight} onCancel={onCancel} />
        ))}
      </ul>
    </>
  );
}

function InvoiceRow({ row, status, fresh, onCancel }: { row: Row; status: string; fresh: boolean; onCancel: Props["onCancel"] }) {
  const { id, invoice, payment } = row;
  const t = tokenByContract(invoice.token);
  const paidWith = payment && tokenByContract(payment.token_in);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const detail = payment
    ? `Paid ${day(payment.paid_at)}${paidWith ? ` with ${money(payment.amount_in, paidWith.decimals, { max: 4 })} ${paidWith.symbol}` : ""}`
    : status === "Open"
      ? invoice.expires_at > 0n
        ? `Open until ${day(invoice.expires_at)}`
        : "Open, no expiry"
      : status === "Expired"
        ? `Expired ${day(invoice.expires_at)}`
        : "No longer payable";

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
    <li className={s.row} data-id={String(id)} data-fresh={fresh || undefined} data-confirm={(status === "Open" && confirm) || undefined}>
      <Link to={`/pay/${id}`} className={s.main}>
        <span className={s.amount}>
          {t ? money(invoice.amount, t.decimals) : String(invoice.amount)} <small>{t?.symbol}</small>
        </span>
        <span className={s.meta}>
          {invoiceNumber(id)}
          {invoice.reference && ` · ${invoice.reference}`}
        </span>
      </Link>
      <span className={s.state}>
        <span className={s.badge} data-status={status}>{status}</span>
        <span className={s.detail}>{detail}</span>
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
      </span>
      {error && <p className={s.error} role="alert">{error}</p>}
    </li>
  );
}

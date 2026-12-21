import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { TOKENS, tokenByContract } from "../config";
import { fromUnits } from "../lib/amount";
import {
  bestRoute,
  explain,
  getInvoice,
  getPayment,
  payInvoice,
  quoteRoutes,
  venueName,
  type Invoice,
  type Payment,
  type RouteQuote,
} from "../lib/tender";
import type { Wallet } from "../lib/wallet";

const bps = (v: bigint) => `${(Number(v) / 100).toFixed(2)}%`;

export function Pay({ wallet, onChange }: { wallet: Wallet | null; onChange: () => void }) {
  const id = BigInt(useParams().id ?? "0");
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [payment, setPayment] = useState<Payment | undefined>();
  const [tokenIn, setTokenIn] = useState(TOKENS[0].contract);
  const [routes, setRoutes] = useState<RouteQuote[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function load() {
    try {
      const inv = await getInvoice(id);
      setInvoice(inv);
      if (inv.status.tag === "Paid") setPayment(await getPayment(id));
    } catch (e) {
      setStatus(`Could not load invoice #${id}: ${explain(e)}`);
    }
  }

  useEffect(() => {
    load();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!invoice || invoice.status.tag !== "Open") return;
    setRoutes(null);
    quoteRoutes(id, invoice.token, tokenIn).then(setRoutes);
  }, [invoice, tokenIn, id]);

  async function pay(route: RouteQuote) {
    if (!wallet) return;
    setStatus("Paying…");
    try {
      const { spent, hash } = await payInvoice(wallet, id, tokenIn, route);
      const t = tokenByContract(tokenIn)!;
      setStatus(`Paid ${fromUnits(spent, t.decimals)} ${t.symbol} (${hash})`);
      await load();
      onChange();
    } catch (e) {
      setStatus(`Payment failed: ${explain(e)}`);
    }
  }

  if (!invoice) return <section><h2>Invoice #{String(id)}</h2>{status && <p>{status}</p>}</section>;

  const out = tokenByContract(invoice.token);
  const inTok = tokenByContract(tokenIn)!;
  const best = routes ? bestRoute(routes) : undefined;

  return (
    <section>
      <h2>Invoice #{String(id)}</h2>
      <p>
        {out ? fromUnits(invoice.amount, out.decimals) : String(invoice.amount)} {out?.symbol ?? invoice.token} to{" "}
        <code>{invoice.merchant}</code>
      </p>
      <p>Reference: {invoice.reference || "—"} · Status: {invoice.status.tag}
        {invoice.expires_at > 0n && <> · Expires {new Date(Number(invoice.expires_at) * 1000).toLocaleString()}</>}
      </p>

      {payment && (
        <p>
          Paid with {fromUnits(payment.amount_in, tokenByContract(payment.token_in)?.decimals ?? 7)}{" "}
          {tokenByContract(payment.token_in)?.symbol} via {venueName(payment.venue)} (fair:{" "}
          {fromUnits(payment.fair_in, tokenByContract(payment.token_in)?.decimals ?? 7)}) by <code>{payment.payer}</code>
        </p>
      )}

      {invoice.status.tag === "Open" && (
        <>
          <label>
            Pay with{" "}
            <select value={tokenIn} onChange={(e) => setTokenIn(e.target.value)}>
              {TOKENS.map((t) => <option key={t.contract} value={t.contract}>{t.symbol}</option>)}
            </select>
          </label>
          {!routes && <p>Getting quotes…</p>}
          {routes && (
            <table>
              <thead>
                <tr><th>Route</th><th>You pay</th><th>Fair (oracle)</th><th>vs fair</th><th>Guard</th><th></th></tr>
              </thead>
              <tbody>
                {routes.map((r) => (
                  <tr key={r.venue ?? "direct"}>
                    <td>{r.venueName}{r === best ? " (best)" : ""}</td>
                    {r.quote ? (
                      <>
                        <td>{fromUnits(r.quote.amount_in, inTok.decimals, 4)} {inTok.symbol}</td>
                        <td>{fromUnits(r.quote.fair_in, inTok.decimals, 4)} {inTok.symbol}</td>
                        <td>{bps(r.quote.deviation_bps)}</td>
                        <td>{r.quote.within_guard ? "ok" : "blocked: overpays"}</td>
                        <td>
                          <button disabled={!wallet || !r.quote.within_guard} onClick={() => pay(r)}>Pay</button>
                        </td>
                      </>
                    ) : (
                      <td colSpan={5}>Unavailable: {r.error}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!wallet && <p>Connect a wallet to pay.</p>}
        </>
      )}
      {status && <p>{status}</p>}
    </section>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { TOKENS, tokenByContract } from "../config";
import { fromUnits, toUnits } from "../lib/amount";
import { createInvoice, explain, getInvoice, invoiceCount, type Invoice } from "../lib/tender";
import type { Wallet } from "../lib/wallet";

const SETTLEMENT = TOKENS.filter((t) => t.classic); // stablecoins

export function Merchant({ wallet, onChange }: { wallet: Wallet | null; onChange: () => void }) {
  const [token, setToken] = useState(SETTLEMENT[1].contract);
  const [amount, setAmount] = useState("5");
  const [reference, setReference] = useState("");
  const [hours, setHours] = useState("24");
  const [status, setStatus] = useState<string | null>(null);
  const [mine, setMine] = useState<[bigint, Invoice][]>([]);

  // `known` covers a just-created invoice the RPC node may not reflect yet.
  async function loadMine(known = 0n) {
    if (!wallet) return setMine([]);
    const onChain = await invoiceCount();
    const count = onChain > known ? onChain : known;
    const ids = Array.from({ length: Math.min(Number(count), 30) }, (_, i) => count - BigInt(i));
    const results = await Promise.allSettled(ids.map(async (id) => [id, await getInvoice(id)] as [bigint, Invoice]));
    const all = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    setMine(all.filter(([, inv]) => inv.merchant === wallet.address));
  }

  useEffect(() => {
    loadMine().catch((e) => setStatus(explain(e)));
  }, [wallet]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!wallet) return;
    setStatus("Creating invoice…");
    try {
      const t = tokenByContract(token)!;
      const expiresAt = hours === "0" ? 0n : BigInt(Math.floor(Date.now() / 1000) + Number(hours) * 3600);
      const { id, hash } = await createInvoice(wallet, {
        token,
        amount: toUnits(amount, t.decimals),
        reference,
        expiresAt,
      });
      setStatus(`Invoice #${id} created (${hash})`);
      await loadMine(id);
      onChange();
    } catch (err) {
      setStatus(`Could not create invoice: ${explain(err)}`);
    }
  }

  return (
    <section>
      <h2>Create invoice</h2>
      {!wallet && <p>Connect a wallet first.</p>}
      <form onSubmit={submit}>
        <label>
          Settle in{" "}
          <select value={token} onChange={(e) => setToken(e.target.value)}>
            {SETTLEMENT.map((t) => <option key={t.contract} value={t.contract}>{t.symbol}</option>)}
          </select>
        </label>{" "}
        <label>Amount <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" /></label>{" "}
        <label>Reference <input value={reference} maxLength={64} onChange={(e) => setReference(e.target.value)} /></label>{" "}
        <label>Expires in (hours, 0 = never) <input value={hours} onChange={(e) => setHours(e.target.value)} /></label>{" "}
        <button disabled={!wallet}>Create invoice</button>
      </form>
      {status && <p>{status}</p>}

      <h2>Your invoices</h2>
      {mine.length === 0 && <p>No invoices yet.</p>}
      <ul>
        {mine.map(([id, inv]) => {
          const t = tokenByContract(inv.token);
          return (
            <li key={String(id)}>
              <Link to={`/pay/${id}`}>#{String(id)}</Link> {t ? fromUnits(inv.amount, t.decimals) : inv.amount.toString()}{" "}
              {t?.symbol ?? inv.token} · {inv.reference || "no reference"} · {inv.status.tag}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

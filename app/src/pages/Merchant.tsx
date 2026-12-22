import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { explorerTx, REFERENCE_MAX_LENGTH, TOKENS, tokenByContract } from "../config/testnet";
import { ConnectDialog } from "../components/ConnectDialog";
import { Head, Intro } from "../components/Intro";
import { InvoiceList, type Row } from "../components/InvoiceList";
import { Nav } from "../components/Nav";
import { TokenSelect } from "../components/TokenSelect";
import { toUnits } from "../lib/amount";
import { addTrustlines, getBalances } from "../lib/chain";
import { burstFrom } from "../effects/fluid";
import { day, invoiceNumber } from "../lib/format";
import { friendly } from "../lib/messages";
import { gsap, reduceMotion } from "../effects/motion";
import { cancelInvoice, createInvoice, invoicesOf } from "../lib/onpar";
import { useTitle } from "../hooks/useTitle";
import { useWallet } from "../hooks/useWallet";
import { Leg } from "../ui/Leg";
import { Pill } from "../ui/Pill";
import s from "./Merchant.module.css";

const SETTLE = TOKENS.filter((t) => t.classic);
const PAY_WITH = TOKENS.map((t) => t.symbol).join(", ").replace(/, ([^,]*)$/, " or $1");
const EXPIRY = [
  { label: "1 hour", seconds: 3_600 },
  { label: "1 day", seconds: 86_400 },
  { label: "1 week", seconds: 604_800 },
  { label: "Never", seconds: 0 },
];

type Created = { id: bigint; url: string; expiresAt: bigint; hash: string | null };

export function Merchant() {
  useTitle("Payment links");
  const { wallet, refresh } = useWallet();
  const [connecting, setConnecting] = useState(false);
  const [rows, setRows] = useState<{ owner: string; rows: Row[]; now: number } | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);

  const load = useCallback(async (owner: string, extra?: Row) => {
    const found = await invoicesOf(owner);
    // The RPC node can trail a just-confirmed invoice by a ledger; keep ours on the list.
    const all = extra && !found.some((r) => r.id === extra.id) ? [extra, ...found] : found;
    setRows({ owner, rows: all, now: Math.floor(Date.now() / 1000) });
  }, []);

  useEffect(() => {
    if (!wallet) return;
    let live = true;
    invoicesOf(wallet.address).then(
      (found) => live && setRows({ owner: wallet.address, rows: found, now: Math.floor(Date.now() / 1000) }),
      (e) => live && setListError(friendly(e, "Your invoices couldn't be loaded. Refresh to try again.")),
    );
    return () => {
      live = false;
    };
  }, [wallet]);

  const mine = wallet && rows?.owner === wallet.address ? rows : null;

  async function cancel(id: bigint) {
    if (!wallet) return;
    await cancelInvoice(wallet, id);
    await load(wallet.address);
  }

  return (
    <>
      <Nav />
      <main className={s.page}>
        <Intro phase="ready">
          <Head
            kicker="Payment links"
            title="Bill in your currency."
            dim="Get exactly that."
            sub="Make a link for any amount. Your customer pays with whatever they hold, and you receive the exact amount you asked for."
          />
          <CreateCard
            created={created}
            onCreated={(c, row) => {
              setCreated(c);
              // The link exists either way; a failed refresh only delays the list and balances.
              if (wallet) load(wallet.address, row).catch(console.error);
              refresh().catch(console.error);
            }}
            onReset={() => setCreated(null)}
            onConnect={() => setConnecting(true)}
          />
        </Intro>

        <section className={s.list} aria-labelledby="invoices-title">
          <h2 id="invoices-title" className={s.listTitle}>
            Your links. <span>Newest first.</span>
          </h2>
          {!wallet ? (
            <p className={s.empty}>Connect a wallet to see the links you've made.</p>
          ) : listError ? (
            <p className={s.empty} role="alert">{listError}</p>
          ) : !mine ? (
            <div className={s.skeleton} aria-hidden="true"><i /><i /><i /></div>
          ) : mine.rows.length === 0 ? (
            <p className={s.empty}>No links yet. Your first one takes a few seconds.</p>
          ) : (
            <InvoiceList rows={mine.rows} now={mine.now} highlight={created?.id} onCancel={cancel} />
          )}
        </section>
      </main>
      <ConnectDialog open={connecting} onClose={() => setConnecting(false)} />
    </>
  );
}

type CardProps = {
  created: Created | null;
  onCreated: (c: Created, row: Row) => void;
  onReset: () => void;
  onConnect: () => void;
};

function CreateCard({ created, onCreated, onReset, onConnect }: CardProps) {
  const { wallet } = useWallet();
  // The landing page can hand over a starting amount and currency: /links?amount=1000&token=EURC
  const [params] = useSearchParams();
  const [token, setToken] = useState(
    SETTLE.find((t) => t.symbol === params.get("token"))?.contract ?? SETTLE.find((t) => t.symbol === "USDC")?.contract ?? SETTLE[0].contract,
  );
  const [amount, setAmount] = useState(() => (/^\d+(\.\d+)?$/.test(params.get("amount") ?? "") ? params.get("amount")! : ""));
  const [reference, setReference] = useState("");
  const [expiry, setExpiry] = useState(EXPIRY[2].seconds);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const lastHeight = useRef(0);

  // Morph the card's height between the form and the share view.
  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const from = lastHeight.current;
    lastHeight.current = el.offsetHeight;
    if (!from || reduceMotion()) return;
    const t = gsap.timeline();
    t.fromTo(el, { height: from }, { height: el.offsetHeight, duration: 0.6, ease: "power3.inOut", clearProps: "height" })
      .from(el.children, { opacity: 0, y: 10, duration: 0.6, stagger: 0.05, ease: "expo.out" }, 0.25);
    return () => {
      t.progress(1).kill();
    };
  }, [created]);

  const tok = tokenByContract(token)!;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!wallet) return onConnect();
    let units: bigint;
    try {
      units = toUnits(amount || "0", tok.decimals);
    } catch {
      return setError(`Enter an amount like 25 or 12.50, with at most ${tok.decimals} decimals.`);
    }
    if (units <= 0n) return setError("Enter an amount above zero.");
    setError(null);
    try {
      // A Stellar account can only receive a currency it has opted into.
      const held = await getBalances(wallet.address);
      if (held[tok.symbol] === null) {
        setBusy(`Adding ${tok.symbol} to your wallet`);
        await addTrustlines(wallet, [tok]);
      }
      setBusy("Creating link");
      const expiresAt = expiry ? BigInt(Math.floor(Date.now() / 1000) + expiry) : 0n;
      const { id, hash } = await createInvoice(wallet, { token, amount: units, reference: reference.trim(), expiresAt });
      burstFrom(card.current);
      onCreated(
        { id, url: `${location.origin}/pay/${id}`, expiresAt, hash: hash ?? null },
        { id, invoice: { merchant: wallet.address, token, amount: units, reference: reference.trim(), expires_at: expiresAt, status: { tag: "Open", values: undefined } } },
      );
      setAmount("");
      setReference("");
    } catch (err) {
      console.error(err);
      setError(friendly(err, "The link wasn't created. Try again."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div ref={card} className={s.card} data-intro="card">
      {created ? (
        <Share created={created} onReset={onReset} />
      ) : (
        <form className={s.form} onSubmit={submit} noValidate>
          <Leg
            label="You receive"
            inputId="amount"
            amount={
              <input
                id="amount"
                className={s.amountInput}
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value.replace(",", ".").replace(/[^\d.]/g, ""));
                  setError(null);
                }}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                aria-describedby="amount-note"
              />
            }
            token={<TokenSelect value={token} onChange={setToken} tokens={SETTLE} balances={null} label="Bill in" disabled={!!busy} />}
            foot={<span id="amount-note">Customers can pay in {PAY_WITH}</span>}
          />

          <div className={s.fields}>
            <label className={s.field}>
              <span>Reference</span>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={REFERENCE_MAX_LENGTH}
                placeholder="Order or invoice number (optional)"
                autoComplete="off"
              />
            </label>
            <fieldset className={s.field}>
              <legend>Link expires after</legend>
              <div className={s.segments}>
                {EXPIRY.map((o) => (
                  <label key={o.label} className={s.segment}>
                    <input type="radio" name="expiry" checked={expiry === o.seconds} onChange={() => setExpiry(o.seconds)} />
                    <span>{o.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <Pill type="submit" block busy={!!busy}>
            {busy ?? (wallet ? "Create payment link" : "Connect wallet to create")}
          </Pill>
          {error && <p className={s.error} role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}

function Share({ created, onReset }: { created: Created; onReset: () => void }) {
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

  useEffect(() => {
    QRCode.toString(created.url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0a0c14", light: "#0000" } }).then(
      setQr,
      console.error, // the link below still works without its QR code
    );
  }, [created.url]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <div className={s.share}>
      <div className={s.shareHead}>
        <p className={s.shareTitle}>Link ready</p>
        <p className={s.shareSub}>
          Invoice {invoiceNumber(created.id)} · {created.expiresAt ? `works until ${day(created.expiresAt)}` : "never expires"}
          {created.hash && (
            <>
              {" · "}
              <a href={explorerTx(created.hash)} target="_blank" rel="noreferrer">
                transaction <span aria-hidden="true">↗</span>
              </a>
            </>
          )}
        </p>
      </div>
      <div className={s.qr} role="img" aria-label="QR code for the payment link" dangerouslySetInnerHTML={{ __html: qr }} />
      <div className={s.url}>
        <code>{created.url.replace(/^https?:\/\//, "")}</code>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(created.url).then(() => setCopied("yes"), () => setCopied("failed"))}
          aria-live="polite"
        >
          {copied === "yes" ? "Copied" : copied === "failed" ? "Select to copy" : "Copy"}
        </button>
      </div>
      <div className={s.actions}>
        <Link to={`/pay/${created.id}`} className={s.ghostLink}>Open checkout</Link>
        <Pill tone="ghost" type="button" onClick={onReset}>New link</Pill>
      </div>
    </div>
  );
}


import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { explorerTx, REFERENCE_MAX_LENGTH, TOKENS, tokenByContract } from "../config/testnet";
import { ConnectDialog } from "../components/ConnectDialog";
import { InvoiceList, type Row } from "../components/InvoiceList";
import { Nav } from "../components/Nav";
import { TokenSelect } from "../components/TokenSelect";
import { toUnits } from "../lib/amount";
import { addTrustlines, getBalances } from "../lib/chain";
import { day, groupDigits, invoiceNumber, money } from "../lib/format";
import { friendly } from "../lib/messages";
import { gsap, reduceMotion, SplitText } from "../effects/motion";
import { cancelInvoice, createInvoice, invoicesOf } from "../lib/onpar";
import { useTitle } from "../hooks/useTitle";
import { useWallet } from "../hooks/useWallet";
import { Pill, PillLink } from "../ui/Pill";
import { TokenIcon } from "../ui/TokenChip";
import s from "./Merchant.module.css";

const SETTLE = TOKENS.filter((t) => t.classic);
const PAY_WITH = TOKENS.map((t) => t.symbol).join(", ").replace(/, ([^,]*)$/, " or $1");
const EXPIRY = [
  { label: "1 hour", seconds: 3_600 },
  { label: "1 day", seconds: 86_400 },
  { label: "1 week", seconds: 604_800 },
  { label: "Never", seconds: 0 },
];

type Created = { id: bigint; token: string; amount: bigint; url: string; expiresAt: bigint; hash: string | null };

export function Merchant() {
  useTitle("Payment links");
  const { wallet, refresh } = useWallet();
  const [connecting, setConnecting] = useState(false);
  const [rows, setRows] = useState<{ owner: string; rows: Row[]; now: number } | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const hero = useRef<HTMLElement>(null);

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

  // The landing hero's entrance, quicker: words tip up, the card follows.
  useLayoutEffect(() => {
    const el = hero.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      const split = SplitText.create(el.querySelectorAll("h1 [data-line]"), { type: "words" });
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .from(split.words, { yPercent: 50, rotateX: -45, opacity: 0, transformOrigin: "50% 100%", duration: 0.8, stagger: 0.04 }, 0.05)
        .from("[data-rise]", { y: 14, opacity: 0, duration: 0.6, ease: "power3.out" }, 0.3)
        .from("[data-card]", { y: 80, opacity: 0, duration: 1.1 }, 0.2);
    }, el);
    return () => ctx.revert();
  }, []);

  const mine = wallet && rows?.owner === wallet.address ? rows : null;

  async function cancel(id: bigint) {
    if (!wallet) return;
    await cancelInvoice(wallet, id);
    await load(wallet.address);
  }

  return (
    <>
      <Nav />
      <main>
        <section ref={hero} className={s.hero} aria-labelledby="links-title">
          <div className={s.grid}>
            <div>
              <h1 id="links-title" className={s.title}>
                <span data-line>Bill in your currency.</span> <span data-line className={s.dim}>Get exactly that.</span>
              </h1>
              <p className={s.lead} data-rise>
                Customers pay in {PAY_WITH}. You receive the amount on the link, to the cent.
              </p>
            </div>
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
          </div>
        </section>

        <section className={s.panel} aria-labelledby="invoices-title">
          <div className={s.inner}>
            <h2 id="invoices-title" className={s.h2}>
              Your links. <span className={s.dim}>Newest first.</span>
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
              <InvoiceList rows={mine.rows} now={mine.now} settle={SETTLE} highlight={created?.id} onCancel={cancel} />
            )}
          </div>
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
      .from(el.firstElementChild!.children, { opacity: 0, y: 10, duration: 0.6, stagger: 0.05, ease: "expo.out" }, 0.25);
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
      onCreated(
        { id, token, amount: units, url: `${location.origin}/pay/${id}`, expiresAt, hash: hash ?? null },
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
    <div ref={card} className={s.card} data-card>
      {created ? (
        <Share created={created} onReset={onReset} />
      ) : (
        <form onSubmit={submit} noValidate>
          <div className={s.leg}>
            <label className={s.label} htmlFor="amount">You receive</label>
            <div className={s.legRow}>
              <span className={s.field}>
                <input
                  id="amount"
                  className={s.amount}
                  value={groupDigits(amount)}
                  onChange={(e) => {
                    setAmount(e.target.value.replace(/,/g, "").replace(/[^\d.]/g, ""));
                    setError(null);
                  }}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                />
              </span>
              <TokenSelect value={token} onChange={setToken} tokens={SETTLE} balances={null} label="Bill in" disabled={!!busy} />
            </div>
          </div>

          <label className={s.row}>
            <span className={s.label}>Reference</span>
            <input
              className={s.text}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              maxLength={REFERENCE_MAX_LENGTH}
              placeholder="Optional, like an order number"
              autoComplete="off"
            />
          </label>

          <fieldset className={s.row}>
            <legend className={s.label}>Expires after</legend>
            <div className={s.segments}>
              {EXPIRY.map((o) => (
                <label key={o.label} className={s.segment}>
                  <input type="radio" name="expiry" checked={expiry === o.seconds} onChange={() => setExpiry(o.seconds)} />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className={s.foot}>
            <Pill type="submit" block busy={!!busy}>
              {busy ?? (wallet ? "Create payment link" : "Connect wallet to create")}
            </Pill>
            {error ? (
              <p className={s.error} role="alert">{error}</p>
            ) : (
              <p className={s.note}>Customers can pay in {PAY_WITH}.</p>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function Share({ created, onReset }: { created: Created; onReset: () => void }) {
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const tok = tokenByContract(created.token)!;

  useEffect(() => {
    QRCode.toString(created.url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f1412", light: "#0000" } }).then(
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
      <div className={s.shareTop}>
        <span>Invoice {invoiceNumber(created.id)}</span>
        <span className={s.open}>Open</span>
      </div>
      <span className={s.label}>Amount due</span>
      <div className={s.due}>
        <span>{money(created.amount, tok.decimals)}</span>
        <span className={s.cur}>
          <TokenIcon symbol={tok.symbol} size={24} />
          {tok.symbol}
        </span>
      </div>

      <div className={s.link}>
        <div className={s.qr} role="img" aria-label="QR code for the payment link" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className={s.linkText}>
          <span className={s.label}>Payment link</span>
          <code>{created.url.replace(/^https?:\/\//, "")}</code>
          <span className={s.note}>
            {created.expiresAt ? `Works until ${day(created.expiresAt)}` : "Never expires"}
            {created.hash && (
              <>
                {" · "}
                <a href={explorerTx(created.hash)} target="_blank" rel="noreferrer">
                  Transaction <span aria-hidden="true">↗</span>
                </a>
              </>
            )}
          </span>
          <button
            type="button"
            className={s.copy}
            onClick={() => navigator.clipboard.writeText(created.url).then(() => setCopied("yes"), () => setCopied("failed"))}
            aria-live="polite"
          >
            {copied === "yes" ? "Copied" : copied === "failed" ? "Select the link to copy" : "Copy link"}
          </button>
        </div>
      </div>

      <div className={s.actions}>
        <PillLink tone="ghost" to={`/pay/${created.id}`}>Open checkout</PillLink>
        <Pill tone="ghost" type="button" onClick={onReset}>New link</Pill>
      </div>
    </div>
  );
}

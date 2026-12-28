import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { explorerTx, REFERENCE_MAX_LENGTH, TOKENS, tokenByContract, type Token } from "../config/testnet";
import { ConnectDialog } from "../components/ConnectDialog";
import { InvoiceList, type Row } from "../components/InvoiceList";
import { Nav } from "../components/Nav";
import { TokenSelect } from "../components/TokenSelect";
import { toUnits } from "../lib/amount";
import { addTrustlines, getBalances } from "../lib/chain";
import { day, groupDigits, invoiceNumber, money, shortAddress } from "../lib/format";
import { MAX_DEVIATION_PCT } from "../lib/market";
import { friendly } from "../lib/messages";
import { gsap, reduceMotion, SplitText } from "../effects/motion";
import { cancelInvoice, createInvoice, invoicesOf } from "../lib/onpar";
import { useFairRates, type FairRates } from "../hooks/useFairRates";
import { useTitle } from "../hooks/useTitle";
import { useWallet } from "../hooks/useWallet";
import { Pill } from "../ui/Pill";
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

type Draft = { token: string; amount: bigint; reference: string; expiresAt: bigint };
type Created = Draft & { id: bigint; url: string; hash: string | null };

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

  // The landing hero's entrance, quicker: words tip up, the builder follows.
  useLayoutEffect(() => {
    const el = hero.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      const split = SplitText.create(el.querySelectorAll("h1 [data-line]"), { type: "words" });
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .from(split.words, { yPercent: 50, rotateX: -45, opacity: 0, transformOrigin: "50% 100%", duration: 0.8, stagger: 0.04 }, 0.05)
        .from("[data-rise]", { y: 14, opacity: 0, duration: 0.6, ease: "power3.out" }, 0.3)
        .from("[data-builder]", { y: 60, opacity: 0, duration: 1.1 }, 0.2)
        .from("[data-ticket]", { y: 30, opacity: 0, duration: 1 }, 0.45);
    }, el);
    return () => ctx.revert();
  }, []);

  const mine = wallet && rows?.owner === wallet.address ? rows : null;

  async function cancel(id: bigint) {
    if (!wallet) return;
    await cancelInvoice(wallet, id);
    await load(wallet.address);
  }

  const notice = !wallet
    ? "Connect a wallet to see the links you've made."
    : listError
      ? listError
      : mine?.rows.length === 0
        ? "No links yet. Your first one takes a few seconds."
        : null;

  return (
    <>
      <Nav />
      <main>
        <section ref={hero} className={s.hero} aria-labelledby="links-title">
          <div className={s.inner}>
            <p className={s.eyebrow} data-rise>
              <i aria-hidden="true" />
              Payment links
            </p>
            <header className={s.head}>
              <h1 id="links-title" className={s.title}>
                <span data-line>Bill in your currency.</span> <span data-line className={s.dim}>Get exactly that.</span>
              </h1>
              <p className={s.lead} data-rise>
                Customers pay in {PAY_WITH}. You receive the amount on the link, to the cent.
              </p>
            </header>
            <Builder
              created={created}
              onCreated={(c, row) => {
                setCreated(c);
                // The link exists either way; a failed refresh only delays the list and balances.
                if (wallet) load(wallet.address, row).catch(console.error);
                refresh().catch(console.error);
              }}
              onEdit={() => setCreated(null)}
              onConnect={() => setConnecting(true)}
            />
          </div>
        </section>

        <section className={s.panel} aria-labelledby="invoices-title">
          <div className={s.inner}>
            <h2 id="invoices-title" className={s.h2}>
              Your links. <span className={s.dim}>Newest first.</span>
            </h2>
            {notice ? (
              <p className={s.empty} role={listError ? "alert" : undefined}>{notice}</p>
            ) : !mine ? (
              <div className={s.skeleton} aria-hidden="true"><i /><i /><i /></div>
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

type BuilderProps = {
  created: Created | null;
  onCreated: (c: Created, row: Row) => void;
  onEdit: () => void;
  onConnect: () => void;
};

/** The form on the left; on the right, the link as the customer will see it, filled in as you type. */
function Builder({ created, onCreated, onEdit, onConnect }: BuilderProps) {
  const { wallet } = useWallet();
  const rates = useFairRates();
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
  // Only for the preview's due date, which shows the day; the real expiry is set on submit.
  const [openedAt] = useState(() => Math.floor(Date.now() / 1000));

  const tok = tokenByContract(token)!;
  const units = parse(amount, tok.decimals);

  // Any edit after a link is made starts the next one, so the preview goes back to a draft.
  function edit<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setError(null);
      if (created) onEdit();
    };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!wallet) return onConnect();
    if (units === null) return setError(`Enter an amount like 25 or 12.50, with at most ${tok.decimals} decimals.`);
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
      const ref = reference.trim();
      const expiresAt = expiry ? BigInt(Math.floor(Date.now() / 1000) + expiry) : 0n;
      const { id, hash } = await createInvoice(wallet, { token, amount: units, reference: ref, expiresAt });
      onCreated(
        { id, token, amount: units, reference: ref, expiresAt, url: `${location.origin}/pay/${id}`, hash: hash ?? null },
        { id, invoice: { merchant: wallet.address, token, amount: units, reference: ref, expires_at: expiresAt, status: { tag: "Open", values: undefined } } },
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

  const draft: Draft = {
    token,
    amount: units ?? 0n,
    reference: reference.trim(),
    expiresAt: expiry ? BigInt(openedAt + expiry) : 0n,
  };

  return (
    <div className={s.builder} data-builder>
      <form className={s.form} onSubmit={submit} noValidate>
        <div className={s.leg}>
          <label className={s.label} htmlFor="amount">You receive</label>
          <div className={s.legRow}>
            <span className={s.field}>
              <input
                id="amount"
                className={s.amount}
                value={groupDigits(amount)}
                onChange={(e) => edit(setAmount)(e.target.value.replace(/,/g, "").replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
              />
            </span>
            <TokenSelect value={token} onChange={edit(setToken)} tokens={SETTLE} balances={null} label="Bill in" disabled={!!busy} />
          </div>
        </div>

        <label className={s.row}>
          <span className={s.label}>Reference</span>
          <input
            className={s.text}
            value={reference}
            onChange={(e) => edit(setReference)(e.target.value)}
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
                <input type="radio" name="expiry" checked={expiry === o.seconds} onChange={() => edit(setExpiry)(o.seconds)} />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <dl className={s.sum}>
          <div>
            <dt>You receive</dt>
            <dd>
              <b>{money(units ?? 0n, tok.decimals)}</b> {tok.symbol}
            </dd>
          </div>
          <div>
            <dt>Onpar keeps</dt>
            <dd>0.00 {tok.symbol}</dd>
          </div>
          <div>
            <dt>Paid into</dt>
            <dd className={s.mono}>{wallet ? shortAddress(wallet.address) : "Your wallet"}</dd>
          </div>
        </dl>

        <div className={s.foot}>
          <Pill type="submit" block busy={!!busy}>
            {busy ?? (wallet ? "Create payment link" : "Connect wallet to create")}
          </Pill>
          {error ? (
            <p className={s.error} role="alert">{error}</p>
          ) : (
            created && <p className={s.done}>Invoice {invoiceNumber(created.id)} is live. Type a new amount for the next one.</p>
          )}
        </div>
      </form>

      <Preview draft={created ?? draft} created={created} rates={rates} />
    </div>
  );
}

/** The typed amount in base units, or null while it isn't a valid amount. */
function parse(amount: string, decimals: number): bigint | null {
  try {
    return toUnits(amount || "0", decimals);
  } catch {
    return null;
  }
}

const TIME = { hour: "2-digit", minute: "2-digit" } as const;

function Preview({ draft, created, rates }: { draft: Draft; created: Created | null; rates: FairRates | null }) {
  const root = useRef<HTMLDivElement>(null);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const tok = tokenByContract(draft.token)!;
  const url = created?.url ?? `${location.origin}/pay/new`;

  useEffect(() => {
    QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0f1412", light: "#0000" } }).then(
      setQr,
      console.error, // the link text still works without its QR code
    );
  }, [url]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  // A new link: the code wipes in, the link and its actions follow.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !created || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: "expo.out" } })
        .fromTo("[data-qr]", { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.8, ease: "power2.inOut" })
        .from("[data-reveal]", { y: 10, opacity: 0, duration: 0.6, stagger: 0.06 }, 0.15);
    }, el);
    return () => ctx.revert();
  }, [created]);

  return (
    <div ref={root} className={s.pane}>
      <div className={s.paneHead}>
        <span>What your customer sees</span>
        <span>
          {rates
            ? rates.snapshot
              ? `Prices from ${day(rates.at.getTime() / 1000)}`
              : `Market prices, ${rates.at.toLocaleTimeString("en-GB", TIME)}`
            : "Getting prices…"}
        </span>
      </div>

      <article className={s.ticket} data-ticket>
        <div className={s.top}>
          <span>{created ? `Invoice ${invoiceNumber(created.id)}` : "New invoice"}</span>
          <span className={s.state} data-live={created ? "" : undefined}>{created ? "Open" : "Draft"}</span>
        </div>
        <span className={s.caption}>Amount due</span>
        <div className={s.due} data-empty={draft.amount === 0n || undefined}>
          <span>{money(draft.amount, tok.decimals)}</span>
          <span className={s.cur}>
            <TokenIcon symbol={tok.symbol} size={22} />
            {tok.symbol}
          </span>
        </div>
        <p className={s.meta}>
          {[draft.reference, draft.expiresAt ? `Due ${day(draft.expiresAt)}` : "No due date"].filter(Boolean).join(" · ")}
        </p>

        <div className={s.options}>
          <span className={s.caption}>They can pay with</span>
          <ul>
            {TOKENS.map((t) => (
              <PayOption key={t.symbol} pay={t} bill={tok} amount={draft.amount} rates={rates} />
            ))}
          </ul>
        </div>

        <div className={s.share}>
          <div
            className={s.qr}
            data-qr
            data-ghost={created ? undefined : ""}
            role={created ? "img" : undefined}
            aria-label={created ? "QR code for the payment link" : undefined}
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          {created ? (
            <div className={s.shareText}>
              <code data-reveal>{created.url.replace(/^https?:\/\//, "")}</code>
              <span className={s.small} data-reveal>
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
              <span className={s.shareActions} data-reveal>
                <button
                  type="button"
                  className={s.copy}
                  onClick={() => navigator.clipboard.writeText(created.url).then(() => setCopied("yes"), () => setCopied("failed"))}
                  aria-live="polite"
                >
                  {copied === "yes" ? "Copied" : copied === "failed" ? "Select the link to copy" : "Copy link"}
                </button>
                <Link className={s.openLink} to={`/pay/${created.id}`}>
                  Open checkout
                </Link>
              </span>
            </div>
          ) : (
            <p className={s.small}>The link and its QR code appear here once it's created.</p>
          )}
        </div>
      </article>

      <p className={s.paneNote}>Rates move until they pay. Any price more than {MAX_DEVIATION_PCT}% over market is refused.</p>
    </div>
  );
}

function PayOption({ pay, bill, amount, rates }: { pay: Token; bill: Token; amount: bigint; rates: FairRates | null }) {
  const same = pay.symbol === bill.symbol;
  const fair = same ? amount : rates?.fair(bill.symbol, pay.symbol, amount);
  return (
    <li className={s.option} data-empty={amount === 0n || undefined}>
      <span className={s.optionToken}>
        <TokenIcon symbol={pay.symbol} size={20} />
        {pay.symbol}
      </span>
      <span className={s.optionAmount}>
        {fair == null ? <i className={s.wait} aria-label="Loading" /> : `${same || amount === 0n ? "" : "≈ "}${money(fair, pay.decimals, { max: 2, roundUp: true })}`}
      </span>
      <span className={s.optionNote}>{same ? "Exact" : "At market"}</span>
    </li>
  );
}

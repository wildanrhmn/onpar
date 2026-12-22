import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { TOKENS, VENUES, tokenByContract, type Token } from "../config";
import { ConnectDialog } from "../components/ConnectDialog";
import { Head, Intro } from "../components/Intro";
import { Nav } from "../components/Nav";
import { RouteList } from "../components/RouteList";
import { TokenSelect } from "../components/TokenSelect";
import { withBuffer } from "../lib/amount";
import type { Balances } from "../lib/chain";
import { burstFrom } from "../lib/fluid";
import { day, invoiceNumber, money, shortAddress, signedPercent } from "../lib/format";
import { friendly } from "../lib/messages";
import { gsap, reduceMotion } from "../lib/motion";
import {
  SLIPPAGE_BPS,
  bestRoute,
  getGuard,
  getInvoice,
  getPayment,
  payInvoice,
  quoteRoutes,
  type Guard,
  type Invoice,
  type PayStage,
  type Payment,
  type RouteQuote,
} from "../lib/onpar";
import { useTitle } from "../lib/useTitle";
import { useWallet } from "../lib/wallet-context";
import { Leg } from "../ui/Leg";
import { Num } from "../ui/Num";
import { Pill } from "../ui/Pill";
import { Seam } from "../ui/Seam";
import { TokenChip } from "../ui/TokenChip";
import c from "../ui/card.module.css";
import s from "./Checkout.module.css";

const REQUOTE_MS = 20_000;

const STAGE_TEXT: Record<PayStage, string> = {
  preparing: "Checking the route",
  signing: "Confirm in your wallet",
  sending: "Sending payment",
};

type Loaded =
  | { state: "loading" }
  | { state: "missing"; message: string }
  | { state: "ready"; invoice: Invoice; payment?: Payment; checkedAt: number };

type Quotes = { token: string; routes: RouteQuote[] };

async function fetchInvoice(id: bigint): Promise<Loaded> {
  const invoice = await getInvoice(id);
  const payment = invoice.status.tag === "Paid" ? await getPayment(id) : undefined;
  return { state: "ready", invoice, payment, checkedAt: Math.floor(Date.now() / 1000) };
}

export function Checkout() {
  const id = BigInt(useParams().id ?? "0");
  const { wallet, balances, refresh } = useWallet();
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [guard, setGuard] = useState<Guard | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<Quotes | null>(null);
  const [stage, setStage] = useState<PayStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refund, setRefund] = useState<{ units: bigint; token: Token } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const card = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let live = true;
    fetchInvoice(id).then(
      (r) => live && setLoaded(r),
      (e) => live && setLoaded({ state: "missing", message: friendly(e) }),
    );
    getGuard().then((g) => live && setGuard(g), () => {});
    return () => {
      live = false;
    };
  }, [id]);

  const reload = useCallback(() => fetchInvoice(id).then(setLoaded), [id]);

  const invoice = loaded.state === "ready" ? loaded.invoice : null;
  const payment = loaded.state === "ready" ? loaded.payment : undefined;
  const expired = loaded.state === "ready" && loaded.invoice.expires_at > 0n && loaded.checkedAt > Number(loaded.invoice.expires_at);
  const payable = !!invoice && invoice.status.tag === "Open" && !expired;
  const tokenIn = picked ?? (invoice ? defaultToken(invoice, balances) : TOKENS[0].contract);
  const paying = stage !== null;

  useEffect(() => {
    if (!invoice || !payable || paying) return;
    let live = true;
    const run = () =>
      quoteRoutes(id, invoice.token, tokenIn).then((routes) => {
        if (live) setQuotes({ token: tokenIn, routes });
      });
    run();
    const timer = setInterval(run, REQUOTE_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id, invoice, payable, tokenIn, paying]);

  async function pay(route: RouteQuote) {
    if (!wallet) return setConnecting(true);
    setError(null);
    try {
      const { spent, maxIn } = await payInvoice(wallet, id, tokenIn, route, setStage);
      setRefund({ units: maxIn - spent, token: tokenByContract(tokenIn)! });
      burstFrom(card.current);
      if (card.current && !reduceMotion()) {
        await gsap.to(card.current, { opacity: 0, y: -24, scale: 0.97, filter: "blur(8px)", duration: 0.5, ease: "power2.in" });
      }
      await Promise.all([reload(), refresh()]);
    } catch (e) {
      console.error(e);
      setError(friendly(e));
    } finally {
      setStage(null);
    }
  }

  const phase = loaded.state === "ready" ? (payment ? "paid" : payable ? "open" : "closed") : loaded.state;
  useTitle(
    invoice ? (payment ? `Paid ${amountOf(invoice)}` : payable ? `Pay ${amountOf(invoice)}` : `Invoice ${invoiceNumber(id)}`) : `Invoice ${invoiceNumber(id)}`,
  );

  return (
    <>
      <Nav />
      <main className={s.page}>
        <Intro key={phase} phase={phase}>
          {loaded.state === "loading" && <Head kicker={`Invoice ${invoiceNumber(id)}`} title="Opening invoice" dim="One moment." />}
          {loaded.state === "missing" && <Head kicker={`Invoice ${invoiceNumber(id)}`} title="Nothing to pay" dim="here." sub={loaded.message} />}
          {invoice && payment && <Receipt id={id} invoice={invoice} payment={payment} refund={refund} />}
          {invoice && !payment && !payable && (
            <Head
              kicker={kicker(id, invoice)}
              title={invoice.status.tag === "Cancelled" ? "This invoice was cancelled." : "This invoice has expired."}
              dim={invoice.status.tag === "Cancelled" ? "Nothing is owed." : "Ask the merchant for a new one."}
            />
          )}
          {invoice && !payment && payable && (
            <>
              <Head
                kicker={kicker(id, invoice)}
                title={`Pay ${amountOf(invoice)}`}
                dim={`to ${shortAddress(invoice.merchant)}.`}
                sub={`Pay with whatever you hold. They receive exactly ${amountOf(invoice)}.`}
              />
              <PayCard
                cardRef={card}
                invoice={invoice}
                tokenIn={tokenIn}
                onToken={(t) => {
                  setPicked(t);
                  setChosen(null);
                }}
                quotes={quotes?.token === tokenIn ? quotes : null}
                chosen={chosen}
                onChoose={setChosen}
                balances={balances}
                hasWallet={!!wallet}
                stage={stage}
                error={error}
                onPay={pay}
              />
              <p className={s.note} data-intro="note">
                Every route is checked against an independent market price. Routes more than{" "}
                {guard ? `${guard.max_deviation_bps / 100}%` : "1%"} above it are refused, so you never pay a bad rate.
              </p>
            </>
          )}
        </Intro>
      </main>
      <ConnectDialog open={connecting} onClose={() => setConnecting(false)} />
    </>
  );
}

type PayCardProps = {
  cardRef: React.RefObject<HTMLFormElement | null>;
  invoice: Invoice;
  tokenIn: string;
  onToken: (t: string) => void;
  quotes: Quotes | null;
  chosen: string | null;
  onChoose: (key: string) => void;
  balances: Balances | null;
  hasWallet: boolean;
  stage: PayStage | null;
  error: string | null;
  onPay: (r: RouteQuote) => void;
};

function PayCard(p: PayCardProps) {
  const inTok = tokenByContract(p.tokenIn)!;
  const outTok = tokenByContract(p.invoice.token);
  const routes = p.quotes?.routes ?? [];
  const best = bestRoute(routes);
  const selected = routes.find((r) => (r.venue ?? "direct") === p.chosen && r.quote?.within_guard) ?? best;
  const q = selected?.quote;
  const maxIn = q ? withBuffer(q.amount_in, SLIPPAGE_BPS) : 0n;
  const held = p.balances?.[inTok.symbol];
  const short = p.hasWallet && !!p.balances && !!q && (held == null || held < maxIn);
  const payAmount = q ? money(q.amount_in, inTok.decimals, { min: 4, roundUp: true }) : null;

  let label: string;
  if (p.stage) label = STAGE_TEXT[p.stage];
  else if (!p.quotes) label = "Finding routes";
  else if (!selected) label = `No fair route from ${inTok.symbol}`;
  else if (!p.hasWallet) label = "Connect wallet to pay";
  else if (short) label = `Not enough ${inTok.symbol}`;
  else label = `Pay ${payAmount} ${inTok.symbol}`;

  const foot = q
    ? `Fair price ${money(q.fair_in, inTok.decimals, { min: 4, roundUp: true })} · ${selected?.venue ? signedPercent(q.deviation_bps) : "no exchange"}`
    : p.balances
      ? `Balance ${held == null ? "0" : money(held, inTok.decimals, { max: 2 })} ${inTok.symbol}`
      : undefined;

  return (
    <form
      ref={p.cardRef}
      id="card"
      className={c.card}
      data-intro="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (selected) p.onPay(selected);
      }}
    >
      <Leg
        label="You pay"
        amount={payAmount ? <Num value={payAmount} /> : <span className={c.placeholder}>—</span>}
        token={<TokenSelect value={p.tokenIn} onChange={p.onToken} balances={p.balances} disabled={!!p.stage} />}
        foot={foot}
      />
      <Seam />
      <Leg
        label="They receive"
        amount={outTok ? money(p.invoice.amount, outTok.decimals) : String(p.invoice.amount)}
        token={<TokenChip symbol={outTok?.symbol ?? "?"} />}
        foot="Exactly this, whichever route you take"
      />

      <div className={c.routes}>
        <div className={c.routesHead}>
          <span>Routes</span>
          <span>Updates every {REQUOTE_MS / 1000}s</span>
        </div>
        {p.quotes ? (
          routes.length ? (
            <RouteList
              routes={routes}
              token={inTok}
              selected={selected}
              best={best}
              onSelect={(r) => p.onChoose(r.venue ?? "direct")}
              disabled={!!p.stage}
            />
          ) : (
            <p className={s.empty}>No route turns {inTok.symbol} into {outTok?.symbol} yet. Try another currency.</p>
          )
        ) : (
          <div className={c.skeleton} aria-hidden="true"><i /><i /></div>
        )}
      </div>

      <Pill
        type={p.hasWallet ? "submit" : "button"}
        block
        busy={!!p.stage}
        disabled={!p.quotes || !selected || short}
        onClick={p.hasWallet ? undefined : () => selected && p.onPay(selected)}
      >
        {label}
      </Pill>
      {p.error && <p className={s.status} role="alert">{p.error}</p>}
    </form>
  );
}

function Receipt({ id, invoice, payment, refund }: { id: bigint; invoice: Invoice; payment: Payment; refund: { units: bigint; token: Token } | null }) {
  const inTok = tokenByContract(payment.token_in);
  const route = payment.venue ? VENUES.find((v) => v.address === payment.venue)?.label ?? "Exchange" : "Direct transfer";
  const rows: [string, string][] = [
    ["Paid with", inTok ? `${money(payment.amount_in, inTok.decimals, { max: 7 })} ${inTok.symbol}` : "—"],
    ["Fair price at the time", inTok ? `${money(payment.fair_in, inTok.decimals, { max: 7 })} ${inTok.symbol}` : "—"],
    ["Route", route],
  ];
  if (refund && refund.units > 0n) rows.push(["Returned to you", `${money(refund.units, refund.token.decimals, { max: 7 })} ${refund.token.symbol}`]);
  if (invoice.reference) rows.push(["Reference", invoice.reference]);
  rows.push(["Paid by", shortAddress(payment.payer)]);

  return (
    <>
      <Head kicker={`Invoice ${invoiceNumber(id)} · Paid ${day(payment.paid_at)}`} title={`${amountOf(invoice)} paid.`} dim={`to ${shortAddress(invoice.merchant)}.`} />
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
      </div>
    </>
  );
}

function amountOf(invoice: Invoice) {
  const t = tokenByContract(invoice.token);
  return t ? `${money(invoice.amount, t.decimals)} ${t.symbol}` : String(invoice.amount);
}

function kicker(id: bigint, invoice: Invoice) {
  return [`Invoice ${invoiceNumber(id)}`, invoice.reference, invoice.expires_at > 0n ? `Due ${day(invoice.expires_at)}` : ""]
    .filter(Boolean)
    .join(" · ");
}

function defaultToken(invoice: Invoice, balances: Balances | null): string {
  const held = (t: Token) => balances?.[t.symbol] ?? 0n;
  const own = tokenByContract(invoice.token);
  // Pay in the invoice's own currency only if the wallet can cover it; otherwise offer one it holds.
  if (own && held(own) >= invoice.amount) return invoice.token;
  const other = TOKENS.find((t) => t.contract !== invoice.token && held(t) > 0n);
  if (other) return other.contract;
  return own && held(own) > 0n ? invoice.token : TOKENS.find((t) => t.contract !== invoice.token)!.contract;
}

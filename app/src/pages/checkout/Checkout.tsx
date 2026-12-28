import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { GUARD, tokenByContract } from "../../config/testnet";
import { ConnectDialog } from "../../components/ConnectDialog";
import { Head, Intro } from "../../components/Intro";
import { Nav } from "../../components/Nav";
import { gsap, reduceMotion } from "../../effects/motion";
import { useInvoice } from "../../hooks/useInvoice";
import { useQuotes } from "../../hooks/useQuotes";
import { useTitle } from "../../hooks/useTitle";
import { useWallet } from "../../hooks/useWallet";
import { invoiceNumber, shortAddress } from "../../lib/format";
import { amountOf, defaultToken, invoiceLine, isExpired, parseInvoiceId } from "../../lib/invoice";
import { friendly } from "../../lib/messages";
import { getGuard, payInvoice, type PayStage, type RouteQuote } from "../../lib/onpar";
import { PayCard } from "./PayCard";
import { Receipt, type Refund } from "./Receipt";
import s from "./Checkout.module.css";

// Why an invoice can't be paid. "Paid" here means the payment record itself is no longer kept.
const CLOSED = {
  Cancelled: { title: "This invoice was cancelled.", dim: "Nothing is owed." },
  Expired: { title: "This invoice has expired.", dim: "Ask the merchant for a new one." },
  Paid: { title: "This invoice is paid.", dim: "Its receipt is no longer stored." },
};

/** The page a payment link opens: pay an open invoice, or see the receipt of a paid one. */
export function Checkout() {
  const rawId = useParams().id;
  // Each invoice gets a fresh page, so nothing picked on one carries over to the next.
  return <CheckoutPage key={rawId} rawId={rawId} />;
}

function CheckoutPage({ rawId }: { rawId: string | undefined }) {
  const id = parseInvoiceId(rawId);
  const label = id === null ? "Invoice" : `Invoice ${invoiceNumber(id)}`;
  const { wallet, balances, refresh } = useWallet();
  const { loaded, reload } = useInvoice(id);
  const [maxDeviationBps, setMaxDeviationBps] = useState(GUARD.max_deviation_bps);
  const [picked, setPicked] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [stage, setStage] = useState<PayStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settled, setSettled] = useState<{ refund: Refund; hash: string | null } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const card = useRef<HTMLFormElement>(null);

  // The limit shown to payers is read from the contract; the deployed value is the fallback.
  useEffect(() => {
    getGuard().then((g) => setMaxDeviationBps(g.max_deviation_bps), console.error);
  }, []);

  const invoice = loaded.state === "ready" ? loaded.invoice : null;
  const payment = loaded.state === "ready" ? loaded.payment : undefined;
  const payable = loaded.state === "ready" && loaded.invoice.status.tag === "Open" && !isExpired(loaded.invoice, loaded.checkedAt);
  const tokenIn = picked ?? (invoice ? defaultToken(invoice, balances) : "");
  const paying = stage !== null;
  const { quotes, error: quoteError } = useQuotes(id, invoice?.token ?? null, tokenIn, payable && !paying);

  async function pay(route: RouteQuote) {
    if (!wallet) return setConnecting(true);
    if (id === null) return;
    setError(null);
    try {
      const { spent, maxIn, hash } = await payInvoice(wallet, id, tokenIn, route, setStage);
      // Only a swap pulls the signed maximum and returns the rest; a direct transfer sends the exact amount.
      const returned = route.venue ? maxIn - spent : 0n;
      setSettled({ refund: { units: returned, token: tokenByContract(tokenIn)! }, hash: hash ?? null });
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
  useTitle(invoice ? (payment ? `Paid ${amountOf(invoice)}` : payable ? `Pay ${amountOf(invoice)}` : label) : label);

  return (
    <>
      <Nav />
      <main className={s.page}>
        <Intro key={phase} phase={phase} split={phase === "open" || phase === "paid"}>
          {loaded.state === "loading" && <Head kicker={label} title="Opening invoice" dim="One moment." />}
          {loaded.state === "missing" && <Head kicker={label} title="Nothing to pay" dim="here." sub={loaded.message} />}
          {id !== null && invoice && payment && <Receipt id={id} invoice={invoice} payment={payment} refund={settled?.refund ?? null} hash={settled?.hash ?? null} />}
          {id !== null && invoice && !payment && !payable && (
            <Head
              kicker={invoiceLine(id, invoice)}
              title={CLOSED[invoice.status.tag === "Open" ? "Expired" : invoice.status.tag].title}
              dim={CLOSED[invoice.status.tag === "Open" ? "Expired" : invoice.status.tag].dim}
            />
          )}
          {id !== null && invoice && !payment && payable && (
            <>
              <Head
                kicker={invoiceLine(id, invoice)}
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
                quotes={quotes}
                quoteError={quoteError}
                chosen={chosen}
                onChoose={setChosen}
                balances={balances}
                hasWallet={!!wallet}
                stage={stage}
                error={error}
                onPay={pay}
              />
              <ul className={s.guard} data-intro="note" aria-label="How this payment is protected">
                {[
                  "Every route is priced against Reflector, an independent market rate on Stellar.",
                  `Any route more than ${maxDeviationBps / 100}% over that rate is refused.`,
                  "What a swap sets aside but doesn't use comes straight back, in the same transaction.",
                ].map((t) => (
                  <li key={t}>
                    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                      <path d="M5 12.5 10 17 19 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {t}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Intro>
      </main>
      <ConnectDialog open={connecting} onClose={() => setConnecting(false)} />
    </>
  );
}

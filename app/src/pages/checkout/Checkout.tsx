import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { GUARD, tokenByContract } from "../../config/testnet";
import { ConnectDialog } from "../../components/ConnectDialog";
import { PageHead } from "../../components/PageHead";
import { Nav } from "../../components/Nav";
import { useEntrance } from "../../effects/entrance";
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
import { PillLink } from "../../ui/Pill";
import f from "../../ui/frame.module.css";
import s from "./Checkout.module.css";

// Why an invoice can't be paid. "Paid" here means the payment record itself is no longer kept.
const CLOSED = {
  Cancelled: { title: "This invoice was cancelled.", dim: "Nothing is owed.", lead: "The merchant withdrew it, so it can't be paid." },
  Expired: { title: "This invoice has expired.", dim: "Nothing is owed.", lead: "Ask the merchant for a new link." },
  Paid: { title: "This invoice is paid.", dim: "Nothing more is owed.", lead: "Its receipt is no longer stored." },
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
  const root = useRef<HTMLElement>(null);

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
  const closed = CLOSED[invoice?.status.tag === "Open" || !invoice ? "Expired" : invoice.status.tag];
  useEntrance(root, phase);
  useTitle(invoice ? (payment ? `Paid ${amountOf(invoice)}` : payable ? `Pay ${amountOf(invoice)}` : label) : label);

  return (
    <>
      <Nav />
      <main>
        <section ref={root} className={f.inner}>
          {loaded.state === "loading" && (
            <>
              <PageHead kicker={label} tone="quiet" title="Opening invoice" dim="One moment." />
              <div className={`${f.builder} ${s.waiting}`} data-builder aria-hidden="true" />
            </>
          )}
          {loaded.state === "missing" && (
            <>
              <PageHead kicker={label} tone="quiet" title="Nothing to pay" dim="here." lead={loaded.message} />
              <Onward />
            </>
          )}
          {id !== null && invoice && payment && (
            <Receipt id={id} invoice={invoice} payment={payment} refund={settled?.refund ?? null} hash={settled?.hash ?? null} maxDeviationBps={maxDeviationBps} />
          )}
          {id !== null && invoice && !payment && !payable && (
            <>
              <PageHead kicker={invoiceLine(id, invoice)} tone="quiet" title={closed.title} dim={closed.dim} lead={closed.lead} />
              <Onward />
            </>
          )}
          {id !== null && invoice && !payment && payable && (
            <>
              <PageHead
                kicker={invoiceLine(id, invoice)}
                title={`Pay ${amountOf(invoice)}`}
                dim={`to ${shortAddress(invoice.merchant)}.`}
                lead={`Pay with whatever you hold. They receive exactly ${amountOf(invoice)}, and no route over the market rate can run.`}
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
                maxDeviationBps={maxDeviationBps}
                stage={stage}
                error={error}
                onPay={pay}
              />
            </>
          )}
        </section>
      </main>
      <ConnectDialog open={connecting} onClose={() => setConnecting(false)} />
    </>
  );
}

/** Where to go from an invoice that can't be paid. */
function Onward() {
  return (
    <div className={f.actions} data-rise>
      <PillLink to="/links">Make a payment link</PillLink>
      <PillLink to="/" tone="ghost">
        What is Onpar?
      </PillLink>
    </div>
  );
}

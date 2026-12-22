import type { RefObject } from "react";
import { tokenByContract } from "../../config/testnet";
import { RouteList } from "../../components/RouteList";
import { TokenSelect } from "../../components/TokenSelect";
import { REQUOTE_MS, type Quotes } from "../../hooks/useQuotes";
import { withBuffer } from "../../lib/amount";
import type { Balances } from "../../lib/chain";
import { money, signedPercent } from "../../lib/format";
import { SLIPPAGE_BPS, bestRoute, type Invoice, type PayStage, type RouteQuote } from "../../lib/onpar";
import { Leg } from "../../ui/Leg";
import { Num } from "../../ui/Num";
import { Pill } from "../../ui/Pill";
import { Seam } from "../../ui/Seam";
import { TokenChip } from "../../ui/TokenChip";
import c from "../../ui/card.module.css";
import s from "./Checkout.module.css";

const STAGE_TEXT: Record<PayStage, string> = {
  preparing: "Checking the route",
  signing: "Confirm in your wallet",
  sending: "Sending payment",
};

/** A route's key in the list: its venue, or "direct" for paying in the invoice's own currency. */
const routeKey = (r: RouteQuote) => r.venue ?? "direct";

type Props = {
  cardRef: RefObject<HTMLFormElement | null>;
  invoice: Invoice;
  tokenIn: string;
  onToken: (token: string) => void;
  quotes: Quotes | null;
  quoteError: string | null;
  chosen: string | null;
  onChoose: (key: string) => void;
  balances: Balances | null;
  hasWallet: boolean;
  stage: PayStage | null;
  error: string | null;
  onPay: (route: RouteQuote) => void;
};

/** "You pay" over "They receive", the priced routes between them, and the pay button. */
export function PayCard(p: Props) {
  const inTok = tokenByContract(p.tokenIn)!;
  const outTok = tokenByContract(p.invoice.token);
  const routes = p.quotes?.routes ?? [];
  const best = bestRoute(routes);
  const selected = routes.find((r) => routeKey(r) === p.chosen && r.quote?.within_guard) ?? best;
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

  let foot: string | undefined;
  // A swap signs a small ceiling above the quote; whatever isn't used comes back in the same transaction.
  if (q && selected?.venue)
    foot = `Fair price ${money(q.fair_in, inTok.decimals, { min: 4, roundUp: true })} · ${signedPercent(q.deviation_bps)} · at most ${money(maxIn, inTok.decimals, { min: 4, roundUp: true })}`;
  else if (q) foot = `Fair price ${money(q.fair_in, inTok.decimals, { min: 4, roundUp: true })} · no exchange`;
  else if (p.balances) foot = `Balance ${held == null ? "0" : money(held, inTok.decimals, { max: 2 })} ${inTok.symbol}`;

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
            <RouteList routes={routes} token={inTok} selected={selected} best={best} onSelect={(r) => p.onChoose(routeKey(r))} disabled={!!p.stage} />
          ) : (
            <p className={s.empty}>No route turns {inTok.symbol} into {outTok?.symbol} yet. Try another currency.</p>
          )
        ) : p.quoteError ? (
          <p className={s.empty}>{p.quoteError}</p>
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

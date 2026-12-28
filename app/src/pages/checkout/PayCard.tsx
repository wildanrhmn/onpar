import type { RefObject } from "react";
import { tokenByContract } from "../../config/testnet";
import { RouteList } from "../../components/RouteList";
import { TokenSelect } from "../../components/TokenSelect";
import { REQUOTE_MS, type Quotes } from "../../hooks/useQuotes";
import { ParScale } from "../../landing/ParScale";
import { withBuffer } from "../../lib/amount";
import type { Balances } from "../../lib/chain";
import { money, signedPercent } from "../../lib/format";
import { SLIPPAGE_BPS, bestRoute, type Invoice, type PayStage, type RouteQuote } from "../../lib/onpar";
import { Num } from "../../ui/Num";
import { Pill } from "../../ui/Pill";
import { TokenChip } from "../../ui/TokenChip";
import f from "../../ui/frame.module.css";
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
  maxDeviationBps: number;
  stage: PayStage | null;
  error: string | null;
  onPay: (route: RouteQuote) => void;
};

/** What the payer pays and what the merchant gets, beside every route checked against the market. */
export function PayCard(p: Props) {
  const inTok = tokenByContract(p.tokenIn)!;
  const outTok = tokenByContract(p.invoice.token);
  const routes = p.quotes?.routes ?? [];
  const best = bestRoute(routes);
  const selected = routes.find((r) => routeKey(r) === p.chosen && r.quote?.within_guard) ?? best;
  const q = selected?.quote;
  const fair = routes.find((r) => r.quote)?.quote?.fair_in;
  const maxIn = q ? withBuffer(q.amount_in, SLIPPAGE_BPS) : 0n;
  const held = p.balances?.[inTok.symbol];
  const short = p.hasWallet && !!p.balances && !!q && (held == null || held < maxIn);
  const amount = (units: bigint) => money(units, inTok.decimals, { min: 4, roundUp: true });
  const limit = `+${p.maxDeviationBps / 100}%`;

  let label: string;
  if (p.stage) label = STAGE_TEXT[p.stage];
  else if (!p.quotes) label = "Finding routes";
  else if (!selected) label = `No fair route from ${inTok.symbol}`;
  else if (!p.hasWallet) label = "Connect wallet to pay";
  else if (short) label = `Not enough ${inTok.symbol}`;
  else label = `Pay ${amount(q!.amount_in)} ${inTok.symbol}`;

  // A swap signs a small ceiling above the quote; whatever isn't used comes back in the same transaction.
  const summary: [string, string][] = [
    ["Market price", fair != null ? `${amount(fair)} ${inTok.symbol}` : "—"],
    ["Route", selected ? (selected.venue ? `${selected.label} · ${signedPercent(q!.deviation_bps)}` : "Direct, no exchange") : p.quotes ? `None within ${limit}` : "—"],
  ];
  if (q && selected?.venue) summary.push(["At most, unused comes back", `${amount(maxIn)} ${inTok.symbol}`]);
  if (p.hasWallet && p.balances) summary.push(["Your balance", `${held == null ? "0" : money(held, inTok.decimals, { max: 2 })} ${inTok.symbol}`]);

  return (
    <form
      ref={p.cardRef}
      id="card"
      className={f.builder}
      data-builder
      onSubmit={(e) => {
        e.preventDefault();
        if (selected) p.onPay(selected);
      }}
    >
      <div className={s.side}>
        <div className={s.part}>
          <span className={s.label}>You pay</span>
          <div className={s.row}>
            <span className={s.big} data-empty={!q || undefined}>
              {q ? <Num value={amount(q.amount_in)} /> : "—"}
            </span>
            <TokenSelect value={p.tokenIn} onChange={p.onToken} balances={p.balances} disabled={!!p.stage} />
          </div>
        </div>
        <div className={s.part}>
          <span className={s.label}>They receive</span>
          <div className={s.row}>
            <span className={s.big}>{outTok ? money(p.invoice.amount, outTok.decimals) : String(p.invoice.amount)}</span>
            <TokenChip symbol={outTok?.symbol ?? "?"} />
          </div>
          <span className={s.note}>Exactly this, whichever route you take.</span>
        </div>

        <dl className={s.sum}>
          {summary.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        <div className={s.foot}>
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
        </div>
      </div>

      <aside className={f.pane} aria-label="Routes">
        <div className={f.paneHead}>
          <span>Every route, checked</span>
          <span>Updates every {REQUOTE_MS / 1000}s</span>
        </div>
        <div className={s.check}>
          <ParScale className={s.scale} routes={routes} ready={!!p.quotes} />
          {p.quotes ? (
            routes.length ? (
              <RouteList routes={routes} token={inTok} selected={selected} best={best} onSelect={(r) => p.onChoose(routeKey(r))} disabled={!!p.stage} />
            ) : (
              <p className={s.empty}>No route turns {inTok.symbol} into {outTok?.symbol} yet. Try another currency.</p>
            )
          ) : p.quoteError ? (
            <p className={s.empty}>{p.quoteError}</p>
          ) : (
            <div className={s.skeleton} aria-hidden="true">
              <i />
              <i />
            </div>
          )}
        </div>
        <ul className={s.guard}>
          <li>
            <Tick />
            Priced against Reflector, an independent market rate on Stellar.
          </li>
          <li>
            <Tick />
            Any route over {limit} is refused before it can run.
          </li>
          <li>
            <Tick />
            Onpar keeps nothing. Unused funds come straight back.
          </li>
        </ul>
      </aside>
    </form>
  );
}

export function Tick() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
      <path d="M5 12.5 10 17 19 7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

import { Errors } from "../contract/onpar";

const FRIENDLY: Record<string, string> = {
  InvoiceNotFound: "This invoice doesn't exist. Check the link with whoever sent it.",
  InvoiceNotOpen: "This invoice is no longer open. It may have just been paid or cancelled.",
  InvoiceExpired: "This invoice has expired. Ask the merchant for a new one.",
  PriceGuard: "This route's price moved above the fair price. Get a new quote and try again.",
  Slippage: "The price moved while you were confirming. Get a new quote and try again.",
  ShortDelivery: "The exchange delivered less than the invoice amount, so nothing was paid.",
  StalePrice: "The market price is briefly unavailable, so routes can't be checked. Try again in a minute.",
  NoFeed: "This currency can't be priced right now.",
  VenueUnavailable: "This route has no liquidity right now.",
  UnknownVenue: "This route isn't supported.",
  InvalidPrice: "The market price looks wrong, so nothing was paid. Try again shortly.",
  InvalidAmount: "Enter an amount above zero.",
  ReferenceTooLong: "Keep the reference under 64 characters.",
  UnsupportedToken: "Invoices can only be issued in USDC or EURC.",
};

/** A sentence a payer or merchant can act on, for any error the app can hit. */
export function friendly(err: unknown, fallback = "Something went wrong and nothing was paid. Try again."): string {
  const name = explain(err);
  if (FRIENDLY[name]) return FRIENDLY[name];
  if (/reject|declin|denied|cancel/i.test(name)) return "You cancelled the request in your wallet.";
  if (/trustline|balance|insufficient|#10\b|#13\b/i.test(name)) return "Your wallet doesn't hold enough of this currency.";
  return fallback;
}

/** Turns contract errors (`Error(Contract, #8)`) into their names. */
export function explain(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const code = msg.match(/Error\(Contract, #(\d+)\)/)?.[1];
  const known = code ? Errors[Number(code) as keyof typeof Errors] : undefined;
  return known ? known.message : msg.split("\n")[0];
}

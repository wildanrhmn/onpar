import { TOKENS, tokenByContract, type Token } from "../config/testnet";
import type { Balances } from "./chain";
import { day, invoiceNumber, money } from "./format";
import type { Invoice } from "./onpar";

/** The invoice id in a payment link, or null if the link doesn't hold one. */
export function parseInvoiceId(raw: string | undefined): bigint | null {
  return raw && /^\d{1,19}$/.test(raw) ? BigInt(raw) : null;
}

/** "25.00 EURC" */
export function amountOf(invoice: Pick<Invoice, "amount" | "token">) {
  const t = tokenByContract(invoice.token);
  return t ? `${money(invoice.amount, t.decimals)} ${t.symbol}` : String(invoice.amount);
}

export const isExpired = (invoice: Pick<Invoice, "expires_at">, nowSeconds: number) =>
  invoice.expires_at > 0n && nowSeconds > Number(invoice.expires_at);

/** "Invoice 0007 · Order 418 · Due 24 Dec 2026" */
export function invoiceLine(id: bigint, invoice: Pick<Invoice, "reference" | "expires_at">) {
  return [`Invoice ${invoiceNumber(id)}`, invoice.reference, invoice.expires_at > 0n ? `Due ${day(invoice.expires_at)}` : ""]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The currency to offer first: the invoice's own if the wallet can cover it, otherwise one the
 * wallet holds, otherwise any other currency so routes can still be shown.
 */
export function defaultToken(invoice: Pick<Invoice, "amount" | "token">, balances: Balances | null): string {
  const held = (t: Token) => balances?.[t.symbol] ?? 0n;
  const own = tokenByContract(invoice.token);
  if (own && held(own) >= invoice.amount) return invoice.token;
  const other = TOKENS.find((t) => t.contract !== invoice.token && held(t) > 0n);
  if (other) return other.contract;
  if (own && held(own) > 0n) return invoice.token;
  // Nothing held yet: XLM, since every new Stellar wallet starts with some.
  const xlm = TOKENS.find((t) => !t.classic && t.contract !== invoice.token);
  return (xlm ?? TOKENS.find((t) => t.contract !== invoice.token)!).contract;
}

import { contract, rpc } from "@stellar/stellar-sdk";
import { Client, type Guard, type Invoice, type Payment, type Quote } from "../contract/onpar";
import { NETWORK_PASSPHRASE, RPC_URL, ONPAR_CONTRACT, venuesFor } from "../config/testnet";
import { withBuffer } from "./amount";
import { txHash } from "./chain";
import { explain } from "./messages";
import type { Wallet } from "./wallet";

export type { Guard, Invoice, Payment, Quote };

// Read-only calls simulate from this account; it only needs to exist on testnet.
const READ_SOURCE = "GDGF753MYB7CGD7NK64IXFZ2SGHXNA4FEYY6LNZKHT52LENJRL2KDFZA";

export function onparClient(wallet?: Wallet): Client {
  return new Client({
    contractId: ONPAR_CONTRACT,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: wallet?.address ?? READ_SOURCE,
    signTransaction: wallet?.signTransaction,
  });
}

export async function getGuard(): Promise<Guard> {
  const tx = await onparClient().guard();
  return tx.result;
}

function unwrap<T>(r: contract.Result<T>): T {
  if (r.isErr()) throw new Error(r.unwrapErr().message);
  return r.unwrap();
}

/**
 * Result of a simulated call. A failed simulation carries the contract error
 * (`Error(Contract, #n)`) in `simulation.error`; the SDK's decoded result loses it.
 */
function simulated<T>(tx: contract.AssembledTransaction<contract.Result<T>>): T {
  if (tx.simulation && rpc.Api.isSimulationError(tx.simulation)) throw new Error(explain(tx.simulation.error));
  return unwrap(tx.result);
}

export async function getInvoice(id: bigint): Promise<Invoice> {
  const tx = await onparClient().invoice({ id });
  return simulated(tx);
}

export async function getPayment(id: bigint): Promise<Payment | undefined> {
  const tx = await onparClient().payment({ id });
  return tx.result ?? undefined;
}

export async function invoiceCount(): Promise<bigint> {
  const tx = await onparClient().invoice_count();
  return tx.result;
}

/** The newest invoices (up to `scan`) that belong to `merchant`, newest first. */
export async function invoicesOf(merchant: string, scan = 50): Promise<{ id: bigint; invoice: Invoice; payment?: Payment }[]> {
  const count = await invoiceCount();
  const ids = Array.from({ length: Math.min(Number(count), scan) }, (_, i) => count - BigInt(i));
  // Records past their rent are gone for good; skip those, but let any other failure surface.
  const found = await Promise.all(
    ids.map((id) =>
      getInvoice(id).then(
        (invoice) => ({ id, invoice }),
        (e) => {
          if (explain(e) === "InvoiceNotFound") return null;
          throw e;
        },
      ),
    ),
  );
  const mine = found.filter((r): r is NonNullable<typeof r> => r !== null && r.invoice.merchant === merchant);
  return Promise.all(
    mine.map(async (m) => ({ ...m, payment: m.invoice.status.tag === "Paid" ? await getPayment(m.id) : undefined })),
  );
}

export async function cancelInvoice(wallet: Wallet, id: bigint): Promise<void> {
  const tx = await onparClient(wallet).cancel_invoice({ id });
  simulated(tx);
  await tx.signAndSend();
}

export async function createInvoice(
  wallet: Wallet,
  args: { token: string; amount: bigint; reference: string; expiresAt: bigint },
): Promise<{ id: bigint; hash?: string }> {
  const tx = await onparClient(wallet).create_invoice({
    merchant: wallet.address,
    token: args.token,
    amount: args.amount,
    reference: args.reference,
    expires_at: args.expiresAt,
  });
  simulated(tx); // surfaces contract errors from simulation before asking to sign
  const sent = await tx.signAndSend();
  return { id: unwrap(sent.result), hash: txHash(sent) };
}

export interface RouteQuote {
  venue: string | null; // null = pay in the invoice token directly
  label: string;
  quote?: Quote;
  error?: string;
}

/** Quotes every route that could pay invoice `id` with `tokenIn`. */
export async function quoteRoutes(id: bigint, invoiceToken: string, tokenIn: string): Promise<RouteQuote[]> {
  const client = onparClient();
  const routes =
    tokenIn === invoiceToken
      ? [{ venue: null, label: "Direct" }]
      : venuesFor(tokenIn, invoiceToken).map((v) => ({ venue: v.address as string | null, label: v.label }));
  return Promise.all(
    routes.map(async (r) => {
      try {
        const tx = await client.quote({ id, token_in: tokenIn, venue: r.venue ?? undefined });
        return { ...r, quote: simulated(tx) };
      } catch (e) {
        return { ...r, error: explain(e) };
      }
    }),
  );
}

/** Cheapest route the guard accepts, if any. */
export function bestRoute(routes: RouteQuote[]): RouteQuote | undefined {
  return routes
    .filter((r) => r.quote?.within_guard)
    .sort((a, b) => (a.quote!.amount_in < b.quote!.amount_in ? -1 : 1))[0];
}

// Payer tolerance on top of the live quote, in basis points.
export const SLIPPAGE_BPS = 50n;

export type PayStage = "preparing" | "signing" | "sending";

export async function payInvoice(
  wallet: Wallet,
  id: bigint,
  tokenIn: string,
  route: RouteQuote,
  onStage: (stage: PayStage) => void = () => {},
): Promise<{ spent: bigint; maxIn: bigint; hash?: string }> {
  if (!route.quote) throw new Error("No quote for this route");
  onStage("preparing");
  const maxIn = withBuffer(route.quote.amount_in, SLIPPAGE_BPS);
  const tx = await onparClient(wallet).pay({
    id,
    payer: wallet.address,
    token_in: tokenIn,
    venue: route.venue ?? undefined,
    max_in: maxIn,
  });
  simulated(tx);
  onStage("signing");
  await tx.sign();
  onStage("sending");
  const sent = await tx.send();
  return { spent: unwrap(sent.result), maxIn, hash: txHash(sent) };
}

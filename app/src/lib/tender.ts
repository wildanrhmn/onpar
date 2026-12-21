import { contract, rpc } from "@stellar/stellar-sdk";
import { Client, Errors, type Guard, type Invoice, type Payment, type Quote } from "../contract/tender";
import { NETWORK_PASSPHRASE, RPC_URL, TENDER_CONTRACT, VENUES, venuesFor } from "../config";
import { withBuffer } from "./amount";
import { txHash } from "./chain";
import type { Wallet } from "./wallet";

export type { Guard, Invoice, Payment, Quote };

// Read-only calls simulate from this account; it only needs to exist on testnet.
const READ_SOURCE = "GDGF753MYB7CGD7NK64IXFZ2SGHXNA4FEYY6LNZKHT52LENJRL2KDFZA";

export function tenderClient(wallet?: Wallet): Client {
  return new Client({
    contractId: TENDER_CONTRACT,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: wallet?.address ?? READ_SOURCE,
    signTransaction: wallet?.signTransaction,
  });
}

/** Turns contract errors (`Error(Contract, #8)`) into their names. */
export function explain(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const code = msg.match(/Error\(Contract, #(\d+)\)/)?.[1];
  const known = code ? Errors[Number(code) as keyof typeof Errors] : undefined;
  return known ? known.message : msg.split("\n")[0];
}

export async function getGuard(): Promise<Guard> {
  const tx = await tenderClient().guard();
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
  const tx = await tenderClient().invoice({ id });
  return simulated(tx);
}

export async function getPayment(id: bigint): Promise<Payment | undefined> {
  const tx = await tenderClient().payment({ id });
  return tx.result ?? undefined;
}

export async function invoiceCount(): Promise<bigint> {
  const tx = await tenderClient().invoice_count();
  return tx.result;
}

/** The newest invoices (up to `scan`) that belong to `merchant`, newest first. */
export async function invoicesOf(merchant: string, scan = 50): Promise<{ id: bigint; invoice: Invoice; payment?: Payment }[]> {
  const count = await invoiceCount();
  const ids = Array.from({ length: Math.min(Number(count), scan) }, (_, i) => count - BigInt(i));
  const found = await Promise.allSettled(ids.map(async (id) => ({ id, invoice: await getInvoice(id) })));
  const mine = found.flatMap((r) => (r.status === "fulfilled" && r.value.invoice.merchant === merchant ? [r.value] : []));
  return Promise.all(
    mine.map(async (m) => ({ ...m, payment: m.invoice.status.tag === "Paid" ? await getPayment(m.id) : undefined })),
  );
}

export async function cancelInvoice(wallet: Wallet, id: bigint): Promise<void> {
  const tx = await tenderClient(wallet).cancel_invoice({ id });
  simulated(tx);
  await tx.signAndSend();
}

export async function createInvoice(
  wallet: Wallet,
  args: { token: string; amount: bigint; reference: string; expiresAt: bigint },
): Promise<{ id: bigint; hash?: string }> {
  const tx = await tenderClient(wallet).create_invoice({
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
  venueName: string;
  label: string;
  quote?: Quote;
  error?: string;
}

/** Quotes every route that could pay invoice `id` with `tokenIn`. */
export async function quoteRoutes(id: bigint, invoiceToken: string, tokenIn: string): Promise<RouteQuote[]> {
  const client = tenderClient();
  const routes =
    tokenIn === invoiceToken
      ? [{ venue: null, venueName: "Direct transfer", label: "Direct" }]
      : venuesFor(tokenIn, invoiceToken).map((v) => ({ venue: v.address as string | null, venueName: v.name, label: v.label }));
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
  const tx = await tenderClient(wallet).pay({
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

export const venueName = (address?: string) =>
  address ? VENUES.find((v) => v.address === address)?.name ?? address : "Direct transfer";

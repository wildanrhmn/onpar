// Read-only pricing against Stellar mainnet: the oracle's fair price and each venue's real quote,
// judged with the same rule the contract applies. Nothing is signed or sent.
import { Account, Address, BASE_FEE, Contract, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { MAINNET, type MainnetSymbol } from "../config/mainnet.ts";
import network from "../config/testnet.json" with { type: "json" };
import type { RouteQuote } from "./onpar.ts";

// The deployed guard's settings, so a mainnet check judges routes exactly as the contract would.
export const MAX_DEVIATION_BPS = BigInt(network.guard.max_deviation_bps);
export const MAX_DEVIATION_PCT = Number(MAX_DEVIATION_BPS) / 100;
export const MAX_PRICE_AGE = network.guard.max_price_age;

// Simulation needs an existing source account; it is never signed for. This is Circle's USDC issuer.
const source = new Account("GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN", "0");

type Venue = (typeof MAINNET.venues)[number];

export function marketServer(url: string = MAINNET.rpcUrl) {
  return new rpc.Server(url);
}

/** The contract itself said no. Anything else (network, rate limit) is not an answer about the route. */
class ContractRefused extends Error {}

// The public RPC rate-limits bursts, so at most a few reads are in flight, and a 429 or a full
// preflight queue (-32004) is retried.
const MAX_IN_FLIGHT = 4;
let inFlight = 0;
const waiting: (() => void)[] = [];

async function slot<T>(run: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_IN_FLIGHT) await new Promise<void>((go) => waiting.push(go));
  inFlight++;
  try {
    return await run();
  } finally {
    inFlight--;
    waiting.shift()?.();
  }
}

const limited = (e: unknown) => {
  const err = e as { response?: { status?: number }; code?: number } | null;
  return err?.response?.status === 429 || err?.code === -32004;
};

async function view(server: rpc.Server, id: string, method: string, ...args: xdr.ScVal[]): Promise<unknown> {
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: MAINNET.passphrase })
    .addOperation(new Contract(id).call(method, ...args))
    .setTimeout(30)
    .build();
  for (let attempt = 0; ; attempt++) {
    try {
      const sim = await slot(() => server.simulateTransaction(tx));
      if (rpc.Api.isSimulationError(sim)) throw new ContractRefused(sim.error);
      return scValToNative(sim.result!.retval);
    } catch (e) {
      if (!limited(e) || attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 700 * 2 ** attempt));
    }
  }
}

const addr = (a: string) => new Address(a).toScVal();
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });

export type Price = { price: bigint; timestamp: number };

export async function usdPrice(server: rpc.Server, symbol: MainnetSymbol): Promise<Price> {
  const asset = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(symbol)]);
  const data = (await view(server, MAINNET.oracle, "lastprice", asset)) as { price: bigint; timestamp: bigint } | null;
  if (!data) throw new Error(`The oracle has no ${symbol} price`);
  return { price: data.price, timestamp: Number(data.timestamp) };
}

// Mirrors guard::fair_amount_in; all three tokens have 7 decimals, so nothing is rescaled.
export const fairIn = (amountOut: bigint, priceOut: bigint, priceIn: bigint) => (amountOut * priceOut + priceIn - 1n) / priceIn;
export const deviationBps = (amountIn: bigint, fair: bigint) => ((amountIn - fair) * 10_000n) / fair;
export const withinGuard = (amountIn: bigint, fair: bigint) => amountIn * 10_000n <= fair * (10_000n + MAX_DEVIATION_BPS);

const poolTokens = new Map<string, string[]>();

export async function venueQuote(server: rpc.Server, venue: Venue, tokenIn: string, tokenOut: string, amountOut: bigint): Promise<bigint | null> {
  try {
    if (venue.kind === "Soroswap") {
      const path = xdr.ScVal.scvVec([addr(tokenIn), addr(tokenOut)]);
      const amounts = (await view(server, venue.address, "router_get_amounts_in", nativeToScVal(amountOut, { type: "i128" }), path)) as bigint[];
      return amounts[0] > 0n ? amounts[0] : null;
    }
    let tokens = poolTokens.get(venue.address);
    if (!tokens) {
      tokens = (await view(server, venue.address, "get_tokens")) as string[];
      poolTokens.set(venue.address, tokens);
    }
    if (await view(server, venue.address, "get_is_killed_swap")) return null;
    const args = [u32(tokens.indexOf(tokenIn)), u32(tokens.indexOf(tokenOut)), nativeToScVal(amountOut, { type: "u128" })];
    const v = (await view(server, venue.address, "estimate_swap_strict_receive", ...args)) as bigint;
    return v > 0n ? v : null;
  } catch (e) {
    // The contract treats a venue that errors as unavailable; a failed request is passed on instead.
    if (e instanceof ContractRefused) return null;
    throw e;
  }
}

export const venuesBetween = (a: MainnetSymbol, b: MainnetSymbol) =>
  MAINNET.venues.filter((v) => v.kind === "Soroswap" || ((v.pair as readonly string[]).includes(a) && (v.pair as readonly string[]).includes(b)));

/** The payments the site compares: 1,000 of the merchant's currency, paid with another token. */
export const COMPARED_AMOUNT = 10_000_000_000n;
export const COMPARED_PAIRS = [
  { out: "USDC", pay: "XLM" },
  { out: "EURC", pay: "XLM" },
  { out: "USDC", pay: "EURC" },
  { out: "EURC", pay: "USDC" },
] as const satisfies readonly { out: MainnetSymbol; pay: MainnetSymbol }[];

export type Check = { fair: bigint; oldestPriceAt: number; stale: boolean; routes: RouteQuote[] };

/** Every mainnet route that turns `inSym` into exactly `amountOut` of `outSym`, judged like the contract would. */
export async function checkRoutes(server: rpc.Server, outSym: MainnetSymbol, inSym: MainnetSymbol, amountOut: bigint, now = Date.now() / 1000): Promise<Check> {
  const tokenIn = MAINNET.tokens[inSym].contract;
  const tokenOut = MAINNET.tokens[outSym].contract;
  const venues = venuesBetween(inSym, outSym);
  // Prices and quotes don't depend on each other, so they're asked for at the same time.
  const [[pOut, pIn], amounts] = await Promise.all([
    Promise.all([usdPrice(server, outSym), usdPrice(server, inSym)]),
    Promise.all(venues.map((v) => venueQuote(server, v, tokenIn, tokenOut, amountOut))),
  ]);
  const fair = fairIn(amountOut, pOut.price, pIn.price);
  const oldestPriceAt = Math.min(pOut.timestamp, pIn.timestamp);
  const stale = now > oldestPriceAt + MAX_PRICE_AGE;
  const routes = venues.map((v, i): RouteQuote => {
    const base = { venue: v.address, label: v.label };
    const amount = amounts[i];
    if (amount === null) return base;
    return {
      ...base,
      quote: {
        amount_in: amount,
        fair_in: fair,
        deviation_bps: deviationBps(amount, fair),
        oldest_price_at: BigInt(oldestPriceAt),
        within_guard: !stale && withinGuard(amount, fair),
      },
    };
  });
  return { fair, oldestPriceAt, stale, routes };
}

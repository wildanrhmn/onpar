// Testnet settings for the app. Addresses live in testnet.json, which scripts/deploy.sh reads too,
// so the contract and the app can't disagree. All verified on-chain on 21 Dec 2026.
import { Networks } from "@stellar/stellar-sdk";
import network from "./testnet.json" with { type: "json" };

const env = import.meta.env ?? {};

export const NETWORK_PASSPHRASE = Networks.TESTNET;
export const RPC_URL: string = env.VITE_RPC_URL || "https://soroban-testnet.stellar.org";
export const HORIZON_URL: string = env.VITE_HORIZON_URL || "https://horizon-testnet.stellar.org";
export const FRIENDBOT_URL = "https://friendbot.stellar.org";
export const explorerTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const ONPAR_CONTRACT: string = env.VITE_ONPAR_CONTRACT || network.contract;

/** Longest invoice reference the contract accepts (MAX_REFERENCE_LEN in contracts/onpar/src/lib.rs). */
export const REFERENCE_MAX_LENGTH = 64;

/** The guard the contract was deployed with. */
export const GUARD = network.guard;

export interface Token {
  symbol: string;
  contract: string;
  decimals: number;
  /** The classic asset behind the token; null for native XLM. */
  classic: { code: string; issuer: string } | null;
}

export interface Venue {
  kind: "Soroswap" | "Aquarius";
  address: string;
  /** What payers see. */
  label: string;
  /** Symbols this venue swaps between; empty means any pair (a router). */
  pair: string[];
}

export const TOKENS: Token[] = network.tokens;
export const VENUES = network.venues as Venue[];

export const tokenByContract = (contract: string) => TOKENS.find((t) => t.contract === contract);

export function tokenBySymbol(symbol: string): Token {
  const token = TOKENS.find((t) => t.symbol === symbol);
  if (!token) throw new Error(`No testnet token ${symbol}`);
  return token;
}

export const venueByAddress = (address: string) => VENUES.find((v) => v.address === address);

/** Venues that can swap between two token contracts. */
export function venuesFor(a: string, b: string) {
  const pair = [tokenByContract(a)?.symbol, tokenByContract(b)?.symbol];
  return VENUES.filter((v) => v.pair.length === 0 || pair.every((s) => s && v.pair.includes(s)));
}

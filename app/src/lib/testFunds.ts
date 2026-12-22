import { contract } from "@stellar/stellar-sdk";
import { NETWORK_PASSPHRASE, RPC_URL, tokenBySymbol, VENUES } from "../config/testnet";
import { txHash } from "./chain";
import type { Wallet } from "./wallet";

const USDC = tokenBySymbol("USDC");
const XLM = tokenBySymbol("XLM");
const ROUTER = VENUES.find((v) => v.kind === "Soroswap")!.address;

/**
 * Testnet helper: swaps XLM for Circle testnet USDC on Soroswap so a fresh
 * wallet has something to pay with. Requires a USDC trustline.
 */
export async function buyTestUsdc(wallet: Wallet, xlmUnits: bigint): Promise<string | undefined> {
  const router = await contract.Client.from({
    contractId: ROUTER,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: wallet.address,
    signTransaction: wallet.signTransaction,
  });
  // The generic client exposes contract methods dynamically from the on-chain spec.
  const swap = (router as unknown as Record<string, (args: object) => Promise<contract.AssembledTransaction<unknown>>>)
    .swap_exact_tokens_for_tokens;
  const tx = await swap({
    amount_in: xlmUnits,
    amount_out_min: 1n,
    path: [XLM.contract, USDC.contract],
    to: wallet.address,
    deadline: BigInt(Math.floor(Date.now() / 1000) + 300),
  });
  const sent = await tx.signAndSend();
  return txHash(sent);
}

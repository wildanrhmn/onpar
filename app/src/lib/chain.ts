import { Asset, BASE_FEE, Horizon, NotFoundError, Operation, TransactionBuilder, rpc, contract } from "@stellar/stellar-sdk";
import { HORIZON_URL, NETWORK_PASSPHRASE, RPC_URL, TOKENS, type Token } from "../config/testnet";
import { toUnits } from "./amount";
import type { Wallet } from "./wallet";

export const rpcServer = new rpc.Server(RPC_URL);
const horizon = new Horizon.Server(HORIZON_URL);

export type Balances = Record<string, bigint | null>; // null = no trustline / account

/** Balances for the app's tokens, from Horizon. An account that doesn't exist yet holds nothing. */
export async function getBalances(address: string): Promise<Balances> {
  const out: Balances = Object.fromEntries(TOKENS.map((t) => [t.symbol, null]));
  let account;
  try {
    account = await horizon.loadAccount(address);
  } catch (e) {
    if (e instanceof NotFoundError) return out;
    throw e;
  }
  for (const b of account.balances) {
    const t = TOKENS.find((tok) =>
      b.asset_type === "native"
        ? tok.classic === null
        : "asset_code" in b && tok.classic?.code === b.asset_code && tok.classic.issuer === b.asset_issuer,
    );
    if (t) out[t.symbol] = toUnits(b.balance, t.decimals);
  }
  return out;
}

/** Adds trustlines for the given classic tokens in one transaction. */
export async function addTrustlines(wallet: Wallet, tokens: Token[]): Promise<string> {
  const account = await rpcServer.getAccount(wallet.address);
  const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE });
  for (const t of tokens) {
    if (t.classic) builder.addOperation(Operation.changeTrust({ asset: new Asset(t.classic.code, t.classic.issuer) }));
  }
  const tx = builder.setTimeout(60).build();
  const { signedTxXdr } = await wallet.signTransaction(tx.toXDR(), {
    networkPassphrase: NETWORK_PASSPHRASE,
    address: wallet.address,
  });
  return submit(signedTxXdr);
}

async function submit(signedXdr: string): Promise<string> {
  const tx = TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE);
  const sent = await rpcServer.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(`Transaction rejected by the network (${sent.hash})`);
  const final = await rpcServer.pollTransaction(sent.hash, { attempts: 30 });
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction ${sent.hash} ${final.status}`);
  return sent.hash;
}

/** Hash of a sent contract transaction, if it got that far. */
export function txHash(sent: contract.SentTransaction<unknown>): string | undefined {
  return sent.sendTransactionResponse?.hash;
}

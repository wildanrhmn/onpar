import { Keypair, contract } from "@stellar/stellar-sdk";
import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { Networks } from "@creit.tech/stellar-wallets-kit/types";
import { FRIENDBOT_URL, NETWORK_PASSPHRASE } from "../config/testnet";

export interface Wallet {
  kind: "burner" | "extension";
  address: string;
  signTransaction: contract.SignTransaction;
}

const BURNER_KEY = "onpar:burner-secret";

/** Testnet-only throwaway key kept in localStorage, so anyone can try the app without a wallet. */
export function loadBurner(): Wallet | null {
  const secret = localStorage.getItem(BURNER_KEY);
  return secret ? burnerFrom(Keypair.fromSecret(secret)) : null;
}

export function createBurner(): Wallet {
  const kp = Keypair.random();
  localStorage.setItem(BURNER_KEY, kp.secret());
  return burnerFrom(kp);
}

export function forgetBurner() {
  localStorage.removeItem(BURNER_KEY);
}

function burnerFrom(kp: Keypair): Wallet {
  const { signTransaction } = contract.basicNodeSigner(kp, NETWORK_PASSPHRASE);
  return { kind: "burner", address: kp.publicKey(), signTransaction };
}

let kitReady = false;

export async function connectExtension(): Promise<Wallet> {
  if (!kitReady) {
    StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });
    kitReady = true;
  }
  const { address } = await StellarWalletsKit.authModal();
  const signTransaction: contract.SignTransaction = async (xdr, opts) => {
    const res = await StellarWalletsKit.signTransaction(xdr, {
      networkPassphrase: opts?.networkPassphrase ?? NETWORK_PASSPHRASE,
      address,
    });
    return { signedTxXdr: res.signedTxXdr, signerAddress: res.signerAddress };
  };
  return { kind: "extension", address, signTransaction };
}

export async function fundWithFriendbot(address: string) {
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(address)}`);
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  if (String(body.detail ?? "").includes("already funded")) return;
  throw new Error(`Friendbot failed: ${body.detail ?? res.status}`);
}

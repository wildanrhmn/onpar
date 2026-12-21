import { useCallback, useEffect, useState } from "react";
import { TOKENS, EXPLORER_TX } from "../config";
import { fromUnits } from "../lib/amount";
import { addTrustlines, getBalances, type Balances } from "../lib/chain";
import { buyTestUsdc } from "../lib/testFunds";
import { explain } from "../lib/tender";
import {
  connectExtension,
  createBurner,
  forgetBurner,
  fundWithFriendbot,
  loadBurner,
  type Wallet,
} from "../lib/wallet";

interface Props {
  wallet: Wallet | null;
  onWallet: (w: Wallet | null) => void;
  refreshKey: number;
}

export function WalletPanel({ wallet, onWallet, refreshKey }: Props) {
  const [balances, setBalances] = useState<Balances | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (wallet) setBalances(await getBalances(wallet.address));
  }, [wallet]);

  useEffect(() => {
    refresh();
  }, [refresh, refreshKey]);

  useEffect(() => {
    if (!wallet) onWallet(loadBurner());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(label: string, fn: () => Promise<string | void | undefined>) {
    setBusy(label);
    setMessage(null);
    try {
      const hash = await fn();
      setMessage(hash ? `${label}: done (${hash})` : `${label}: done`);
      await refresh();
    } catch (e) {
      setMessage(`${label} failed: ${explain(e)}`);
    } finally {
      setBusy(null);
    }
  }

  if (!wallet) {
    return (
      <section>
        <h2>Wallet</h2>
        <button onClick={() => run("Create test wallet", async () => {
          const w = createBurner();
          await fundWithFriendbot(w.address);
          onWallet(w);
        })} disabled={!!busy}>
          Create test wallet
        </button>{" "}
        <button onClick={() => run("Connect wallet", async () => onWallet(await connectExtension()))} disabled={!!busy}>
          Connect wallet
        </button>
        {busy && <p>{busy}…</p>}
        {message && <p>{message}</p>}
      </section>
    );
  }

  const missingTrust = TOKENS.filter((t) => t.classic && balances?.[t.symbol] === null);

  return (
    <section>
      <h2>Wallet ({wallet.kind === "burner" ? "test wallet" : "connected"})</h2>
      <p><code>{wallet.address}</code></p>
      <p>
        {TOKENS.map((t) => (
          <span key={t.symbol}>
            {t.symbol}: {balances?.[t.symbol] == null ? "—" : fromUnits(balances[t.symbol]!, t.decimals, 4)}{"  "}
          </span>
        ))}
      </p>
      <p>
        <button disabled={!!busy} onClick={() => run("Fund with friendbot", () => fundWithFriendbot(wallet.address))}>
          Fund XLM
        </button>{" "}
        {missingTrust.length > 0 && (
          <button disabled={!!busy} onClick={() => run("Add trustlines", () => addTrustlines(wallet, missingTrust))}>
            Add {missingTrust.map((t) => t.symbol).join(" + ")} trustline
          </button>
        )}{" "}
        <button
          disabled={!!busy || balances?.USDC === null}
          onClick={() => run("Swap 50 XLM to USDC", () => buyTestUsdc(wallet, 500_000_000n))}
        >
          Swap 50 XLM → USDC
        </button>{" "}
        <button onClick={() => { if (wallet.kind === "burner") forgetBurner(); onWallet(null); }}>
          Disconnect
        </button>
      </p>
      {busy && <p>{busy}…</p>}
      {message && <p>{message.replace(/\(([0-9a-f]{64})\)/, (_, h) => `(${EXPLORER_TX}${h})`)}</p>}
    </section>
  );
}

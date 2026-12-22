import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { TOKENS } from "../config/testnet";
import { addTrustlines, getBalances, type Balances } from "../lib/chain";
import { buyTestUsdc } from "../lib/testFunds";

/** 50 XLM, swapped for test USDC when a demo wallet asks for funds. */
const DEMO_XLM_TO_SWAP = 500_000_000n;
import { connectExtension, createBurner, forgetBurner, fundWithFriendbot, loadBurner, type Wallet } from "../lib/wallet";

interface WalletState {
  wallet: Wallet | null;
  balances: Balances | null;
  connectDemo: () => Promise<void>;
  connectBrowser: () => Promise<void>;
  disconnect: () => void;
  addDemoFunds: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallet, setWallet] = useState<Wallet | null>(() => loadBurner());
  const [balances, setBalances] = useState<Balances | null>(null);

  const refresh = useCallback(async () => {
    setBalances(wallet ? await getBalances(wallet.address) : null);
  }, [wallet]);

  useEffect(() => {
    let live = true;
    if (wallet) getBalances(wallet.address).then((b) => live && setBalances(b));
    return () => {
      live = false;
    };
  }, [wallet]);

  const value = useMemo<WalletState>(
    () => ({
      wallet,
      balances: wallet ? balances : null,
      connectDemo: async () => {
        const w = createBurner();
        await fundWithFriendbot(w.address);
        setWallet(w);
      },
      connectBrowser: async () => setWallet(await connectExtension()),
      disconnect: () => {
        if (wallet?.kind === "burner") forgetBurner();
        setWallet(null);
      },
      // Demo-network only: trustlines for the app's tokens plus some USDC bought with XLM.
      addDemoFunds: async () => {
        if (!wallet) return;
        const current = await getBalances(wallet.address);
        const missing = TOKENS.filter((t) => t.classic && current[t.symbol] === null);
        if (missing.length) await addTrustlines(wallet, missing);
        await buyTestUsdc(wallet, DEMO_XLM_TO_SWAP);
        await refresh();
      },
      refresh,
    }),
    [wallet, balances, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react/only-export-components
export function useWallet(): WalletState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}

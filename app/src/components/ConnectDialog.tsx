import { useEffect, useRef, useState } from "react";
import { friendly } from "../lib/messages";
import { useWallet } from "../hooks/useWallet";
import s from "./ConnectDialog.module.css";

export function ConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { connectBrowser, connectDemo } = useWallet();
  const [busy, setBusy] = useState<"browser" | "demo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Closing the dialog ourselves to make way for the wallet's own picker isn't the user closing it.
  const handingOff = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  async function choose(kind: "browser" | "demo") {
    const d = ref.current;
    setBusy(kind);
    setError(null);
    // A modal dialog sits above everything and makes the page inert, so the wallet picker
    // would open behind it. Step aside while it's up, and come back only to show an error.
    if (kind === "browser" && d?.open) {
      handingOff.current = true;
      d.close();
    }
    try {
      await (kind === "browser" ? connectBrowser() : connectDemo());
      onClose();
    } catch (e) {
      // Closing the wallet's picker is a change of mind, not an error: just offer the choice again.
      const cancelled = (e as { code?: number } | null)?.code === -1;
      if (!cancelled) {
        console.error(e);
        setError(friendly(e));
      }
      if (d && !d.open) d.showModal();
    } finally {
      setBusy(null);
    }
  }

  return (
    <dialog
      ref={ref}
      className={s.dialog}
      onClose={() => {
        if (handingOff.current) handingOff.current = false;
        else onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="connect-title"
    >
      <h2 id="connect-title" className={s.title}>
        Connect a wallet. <span>Any Stellar wallet works.</span>
      </h2>
      <div className={s.options}>
        <button className={s.option} onClick={() => choose("browser")} disabled={!!busy}>
          <strong>{busy === "browser" ? "Waiting for your wallet…" : "Browser wallet"}</strong>
          <span>Freighter, xBull, Albedo, Lobstr and others.</span>
        </button>
        <button className={s.option} onClick={() => choose("demo")} disabled={!!busy}>
          <strong>{busy === "demo" ? "Creating your demo wallet…" : "Demo wallet"}</strong>
          <span>A fresh wallet with demo funds, kept in this browser only.</span>
        </button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
    </dialog>
  );
}

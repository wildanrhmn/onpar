import { useEffect, useRef, useState } from "react";
import { friendly } from "../lib/messages";
import { useWallet } from "../lib/wallet-context";
import s from "./ConnectDialog.module.css";

export function ConnectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { connectBrowser, connectDemo } = useWallet();
  const [busy, setBusy] = useState<"browser" | "demo" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  async function choose(kind: "browser" | "demo") {
    setBusy(kind);
    setError(null);
    try {
      await (kind === "browser" ? connectBrowser() : connectDemo());
      onClose();
    } catch (e) {
      console.error(e);
      setError(friendly(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <dialog
      ref={ref}
      className={s.dialog}
      onClose={onClose}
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

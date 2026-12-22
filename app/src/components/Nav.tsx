import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TOKENS } from "../config";
import { money, shortAddress } from "../lib/format";
import { friendly } from "../lib/messages";
import { useWallet } from "../lib/wallet-context";
import { Pill, PillLink } from "../ui/Pill";
import { TokenIcon } from "../ui/TokenChip";
import { Wordmark } from "../ui/Wordmark";
import { ConnectDialog } from "./ConnectDialog";
import s from "./Nav.module.css";

/** On the landing page the nav points into the app; inside it, it holds the wallet. */
export function Nav({ landing = false }: { landing?: boolean }) {
  const { wallet, balances, disconnect, addDemoFunds } = useWallet();
  const [connecting, setConnecting] = useState(false);
  const [open, setOpen] = useState(false);
  const [funding, setFunding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function fund() {
    setFunding(true);
    setNote(null);
    try {
      await addDemoFunds();
    } catch (e) {
      console.error(e);
      setNote(friendly(e));
    } finally {
      setFunding(false);
    }
  }

  return (
    <header className={s.nav}>
      <div className={s.inner}>
        <Link to="/" className={s.brand} aria-label="Onpar home">
          <Wordmark />
        </Link>
        <div className={s.end} ref={box}>
          {landing ? (
            <PillLink tone="ink" to="/links" className={s.cta}>
              Open app <span aria-hidden="true">→</span>
            </PillLink>
          ) : wallet ? (
            <>
              <button className={s.wallet} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
                <span className={s.dot} aria-hidden="true" />
                {shortAddress(wallet.address)}
              </button>
              <div className={s.panel} data-open={open || undefined}>
                <p className={s.panelHead}>{wallet.kind === "burner" ? "Demo wallet" : "Connected wallet"}</p>
                <ul className={s.balances}>
                  {TOKENS.map((t) => (
                    <li key={t.symbol}>
                      <TokenIcon symbol={t.symbol} size={22} />
                      <span>{t.symbol}</span>
                      <b>{balances?.[t.symbol] == null ? "—" : money(balances[t.symbol]!, t.decimals, { max: 2 })}</b>
                    </li>
                  ))}
                </ul>
                {wallet.kind === "burner" && (
                  <Pill tone="ghost" block busy={funding} onClick={fund}>
                    {funding ? "Adding funds" : "Add demo USDC"}
                  </Pill>
                )}
                {note && <p className={s.note} role="alert">{note}</p>}
                <button className={s.quiet} onClick={() => { setOpen(false); disconnect(); }}>
                  {wallet.kind === "burner" ? "Forget demo wallet" : "Disconnect"}
                </button>
              </div>
            </>
          ) : (
            <Pill tone="ink" className={s.cta} onClick={() => setConnecting(true)}>
              Connect wallet
            </Pill>
          )}
        </div>
      </div>
      <ConnectDialog open={connecting} onClose={() => setConnecting(false)} />
    </header>
  );
}

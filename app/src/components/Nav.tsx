import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { TOKENS } from "../config/testnet";
import { money, shortAddress } from "../lib/format";
import { friendly } from "../lib/messages";
import { useWallet } from "../hooks/useWallet";
import { Pill } from "../ui/Pill";
import { TokenIcon } from "../ui/TokenChip";
import { Wordmark } from "../ui/Wordmark";
import { ConnectDialog } from "./ConnectDialog";
import { useDismiss } from "../hooks/useDismiss";
import { useNavScroll } from "../hooks/useNavScroll";
import s from "./Nav.module.css";

/** The app's nav: the wordmark, and the wallet with its balances. */
export function Nav() {
  const { wallet, balances, disconnect, addDemoFunds } = useWallet();
  const [connecting, setConnecting] = useState(false);
  const [open, setOpen] = useState(false);
  const [funding, setFunding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setOpen(false), []);
  const { scrolled, hidden, show } = useNavScroll();

  useDismiss(box, open, closeMenu);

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
    <header className={s.nav} data-scrolled={scrolled || undefined} data-hidden={(hidden && !open) || undefined} onFocus={show}>
      <Link to="/" className={s.brand} aria-label="Onpar home">
        <Wordmark />
      </Link>
      <div className={s.end} ref={box}>
          {wallet ? (
            <>
              <button className={s.wallet} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
                {shortAddress(wallet.address)}
                <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                  <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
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
      <ConnectDialog open={connecting} onClose={() => setConnecting(false)} />
    </header>
  );
}

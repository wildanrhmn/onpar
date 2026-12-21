import { useEffect, useRef, useState } from "react";
import { TOKENS, type Token } from "../config";
import type { Balances } from "../lib/chain";
import { money } from "../lib/format";
import { TokenIcon } from "../ui/TokenChip";
import s from "./TokenSelect.module.css";

type Props = { value: string; onChange: (contract: string) => void; balances: Balances | null; disabled?: boolean; tokens?: Token[]; label?: string };

/** The "You pay" currency: a chip that opens a short list, with what the wallet holds. */
export function TokenSelect({ value, onChange, balances, disabled, tokens = TOKENS, label = "Pay with" }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = tokens.find((t) => t.contract === value)!;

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

  return (
    <div className={s.box} ref={box}>
      <button
        type="button"
        className={s.chip}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label} ${current.symbol}. Change currency`}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        <TokenIcon symbol={current.symbol} />
        {current.symbol}
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <ul className={s.list} role="listbox" aria-label={label} data-open={open || undefined}>
        {tokens.map((t) => {
          const bal = balances?.[t.symbol];
          return (
            <li key={t.contract} role="option" aria-selected={t.contract === value}>
              <button
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  onChange(t.contract);
                  setOpen(false);
                }}
              >
                <TokenIcon symbol={t.symbol} size={28} />
                <span>{t.symbol}</span>
                {balances && <b>{bal == null ? "—" : money(bal, t.decimals, { max: 2 })}</b>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

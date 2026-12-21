import type { ReactNode } from "react";
import s from "./ui.module.css";

type Props = { label: string; amount: ReactNode; token: ReactNode; foot?: ReactNode; inputId?: string };

/** One side of an exchange: a label, a big amount, the currency, and a quiet footnote. */
export function Leg({ label, amount, token, foot, inputId }: Props) {
  return (
    <div className={s.leg}>
      {inputId ? (
        <label className={s.legLabel} htmlFor={inputId}>{label}</label>
      ) : (
        <span className={s.legLabel}>{label}</span>
      )}
      <div className={s.legRow}>
        <span className={s.legAmount}>{amount}</span>
        {token}
      </div>
      <p className={s.legFoot}>{foot ?? "\u00a0"}</p>
    </div>
  );
}

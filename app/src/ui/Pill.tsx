import type { ButtonHTMLAttributes } from "react";
import s from "./ui.module.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "mint" | "ghost" | "ink";
  block?: boolean;
  busy?: boolean;
};

export function Pill({ tone = "mint", block, busy, disabled, className, children, ...rest }: Props) {
  return (
    <button
      className={`${s.pill} ${s[tone]} ${block ? s.block : ""} ${className ?? ""}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {children}
      {busy && <span className={s.dots} aria-hidden="true"><i /><i /><i /></span>}
    </button>
  );
}

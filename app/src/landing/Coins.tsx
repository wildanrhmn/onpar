import { TokenIcon } from "../ui/TokenChip";
import s from "./Coins.module.css";

/** The three currencies Onpar settles, overlapped like a hand of coins. */
export function Coins({ size = 26 }: { size?: number }) {
  return (
    <span className={s.coins} style={{ "--size": `${size}px` } as React.CSSProperties} aria-hidden="true">
      {["USDC", "EURC", "XLM"].map((t) => (
        <span key={t} className={s.coin}>
          <TokenIcon symbol={t} size={size} />
        </span>
      ))}
    </span>
  );
}

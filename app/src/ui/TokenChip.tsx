import eurc from "../assets/tokens/eurc.png";
import usdc from "../assets/tokens/usdc.svg";
import xlm from "../assets/tokens/xlm.svg";
import s from "./ui.module.css";

// Official marks: USDC and EURC from Circle's brand assets, the Stellar mark from
// stellar/stellar-design-system (Apache-2.0). The names and marks belong to their owners.
const LOGO: Record<string, string> = { USDC: usdc, EURC: eurc, XLM: xlm };

export function TokenIcon({ symbol, size = 26 }: { symbol: string; size?: number }) {
  const logo = LOGO[symbol];
  if (!logo) {
    return (
      <span className={s.tokenIcon} style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">
        {symbol[0]}
      </span>
    );
  }
  return <img className={s.tokenLogo} src={logo} width={size} height={size} alt="" />;
}

export function TokenChip({ symbol, note }: { symbol: string; note?: string }) {
  return (
    <span className={s.token}>
      <TokenIcon symbol={symbol} />
      {symbol}
      {note && <small>{note}</small>}
    </span>
  );
}

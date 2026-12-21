import s from "./ui.module.css";

const MARK: Record<string, { glyph: string; bg: string }> = {
  USDC: { glyph: "$", bg: "#2775ca" },
  EURC: { glyph: "€", bg: "#1f3f9e" },
  XLM: { glyph: "✦", bg: "#0a0c14" },
};

export function TokenIcon({ symbol, size = 26 }: { symbol: string; size?: number }) {
  const m = MARK[symbol] ?? { glyph: symbol[0], bg: "#666" };
  return (
    <span className={s.tokenIcon} style={{ background: m.bg, width: size, height: size, fontSize: size * 0.5 }} aria-hidden="true">
      {m.glyph}
    </span>
  );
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

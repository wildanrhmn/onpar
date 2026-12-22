/** Display helpers. Amounts the payer pays round up, so the screen never understates them. */

export function money(units: bigint, decimals: number, opts: { max?: number; min?: number; roundUp?: boolean } = {}): string {
  const { max = 4, min = 2, roundUp = false } = opts;
  const drop = 10n ** BigInt(Math.max(decimals - max, 0));
  let v = units / drop;
  if (roundUp && units % drop !== 0n) v += 1n;
  const scale = 10n ** BigInt(Math.min(max, decimals));
  const whole = (v / scale).toLocaleString("en-US");
  let frac = (v % scale).toString().padStart(Math.min(max, decimals), "0").replace(/0+$/, "");
  if (frac.length < min) frac = frac.padEnd(min, "0");
  return frac ? `${whole}.${frac}` : whole;
}

export function signedPercent(bps: bigint): string {
  const n = Number(bps) / 100;
  if (n === 0) return "0%";
  const abs = Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `${n > 0 ? "+" : "−"}${abs}%`;
}

/** How far over the fair price a refused route is, in words that fit a stamp. */
export function overFair(amountIn: bigint, fairIn: bigint): string {
  const ratio = Number(amountIn) / Number(fairIn);
  if (ratio >= 10) return `${Math.round(ratio).toLocaleString("en-US")}× fair`;
  if (ratio >= 2) return `${ratio.toFixed(1)}× fair`;
  return `${((ratio - 1) * 100).toFixed(1)}% over fair`;
}

export function invoiceNumber(id: bigint): string {
  return id.toString().padStart(4, "0");
}

export function day(unixSeconds: bigint | number): string {
  return new Date(Number(unixSeconds) * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Thousands commas for an amount being typed: "1234.5" → "1,234.5". */
export function groupDigits(v: string): string {
  const [whole, frac] = v.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (frac !== undefined ? `.${frac}` : "");
}

export const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

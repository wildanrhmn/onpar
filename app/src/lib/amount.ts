/** Fixed-point helpers for token amounts held as bigint base units. */

export function toUnits(value: string, decimals: number): bigint {
  const clean = value.trim();
  if (!/^\d+(\.\d+)?$/.test(clean)) throw new Error(`Not a valid amount: "${value}"`);
  const [whole, frac = ""] = clean.split(".");
  if (frac.length > decimals) throw new Error(`At most ${decimals} decimal places`);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
}

export function fromUnits(units: bigint, decimals: number, maxFraction = decimals): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  let frac = (abs % base).toString().padStart(decimals, "0").slice(0, maxFraction).replace(/0+$/, "");
  if (frac) frac = "." + frac;
  return `${neg ? "-" : ""}${whole}${frac}`;
}

/** Adds `bps` basis points, rounding up. */
export function withBuffer(units: bigint, bps: bigint): bigint {
  return (units * (10_000n + bps) + 9_999n) / 10_000n;
}

import { describe, expect, it } from "vitest";
import { deviationBps, fairIn, MAX_DEVIATION_BPS, withinGuard } from "./market";

// The app judges mainnet routes with a copy of the contract's guard maths. These are the same
// cases as the contract's own tests (contracts/onpar/src/test.rs), so the two can't drift apart.
const USD = 10n ** 14n;

describe("guard maths, as the contract does it", () => {
  it("prices the fair input and rounds up, never in the payer's disfavour", () => {
    expect(fairIn(100n * 10_000_000n, (USD * 108n) / 100n, USD)).toBe(1_080_000_000n);
    expect(fairIn(1n, (USD * 108n) / 100n, USD)).toBe(2n);
  });

  it("measures deviation in basis points, truncated toward zero", () => {
    expect(deviationBps(10_185n, 10_000n)).toBe(185n);
    expect(deviationBps(9_950n, 10_000n)).toBe(-50n);
    expect(deviationBps(10_000n, 10_000n)).toBe(0n);
  });

  it("allows exactly the configured limit and nothing above it", () => {
    expect(MAX_DEVIATION_BPS).toBe(100n);
    expect(withinGuard(1_010n, 1_000n)).toBe(true);
    expect(withinGuard(1_011n, 1_000n)).toBe(false);
    expect(withinGuard(900n, 1_000n)).toBe(true);
  });
});

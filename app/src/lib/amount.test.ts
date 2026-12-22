import { describe, expect, it } from "vitest";
import { fromUnits, toUnits, withBuffer } from "./amount";

describe("toUnits", () => {
  it("converts decimal strings to base units", () => {
    expect(toUnits("1.5", 7)).toBe(15_000_000n);
    expect(toUnits(" 2 ", 7)).toBe(20_000_000n);
    expect(toUnits("0.0000001", 7)).toBe(1n);
  });

  it("rejects anything that isn't a plain positive decimal", () => {
    for (const bad of ["", "abc", "-1", "1.", ".5", "1e3", "1,5"]) expect(() => toUnits(bad, 7)).toThrow();
  });

  it("rejects more decimals than the token has instead of rounding", () => {
    expect(() => toUnits("0.12345678", 7)).toThrow(/7 decimal/);
  });
});

describe("fromUnits", () => {
  it("drops trailing zeros and keeps the sign", () => {
    expect(fromUnits(15_000_000n, 7)).toBe("1.5");
    expect(fromUnits(10_000_000n, 7)).toBe("1");
    expect(fromUnits(-15_000_000n, 7)).toBe("-1.5");
  });

  it("truncates to maxFraction", () => {
    expect(fromUnits(12_345_678n, 7, 2)).toBe("1.23");
  });
});

describe("withBuffer", () => {
  it("adds basis points and rounds up, so the payer's limit is never short", () => {
    expect(withBuffer(10_000n, 50n)).toBe(10_050n);
    expect(withBuffer(1n, 50n)).toBe(2n);
    expect(withBuffer(0n, 50n)).toBe(0n);
  });
});

import { describe, expect, it } from "vitest";
import { invoiceNumber, money, overFair, shortAddress, signedPercent } from "./format";

describe("money", () => {
  it("shows at least two and at most four decimals by default", () => {
    expect(money(12_500_000n, 7)).toBe("1.25");
    expect(money(0n, 7)).toBe("0.00");
    expect(money(12_340_000_000n, 7)).toBe("1,234.00");
  });

  it("truncates by default and rounds up only when asked", () => {
    expect(money(1_234_567n, 7)).toBe("0.1234");
    expect(money(1_234_567n, 7, { roundUp: true })).toBe("0.1235");
    // An exact value is not bumped by roundUp.
    expect(money(1_234_000n, 7, { roundUp: true })).toBe("0.1234");
  });

  it("respects max and min", () => {
    expect(money(1_000_000n, 7, { max: 2 })).toBe("0.10");
    expect(money(1_234_567n, 7, { max: 7 })).toBe("0.1234567");
    expect(money(1_000_000n, 7, { min: 4 })).toBe("0.1000");
  });
});

describe("signedPercent", () => {
  it("formats basis points with an explicit sign", () => {
    expect(signedPercent(64n)).toBe("+0.64%");
    expect(signedPercent(-7n)).toBe("−0.07%");
    expect(signedPercent(0n)).toBe("0%");
    expect(signedPercent(-8251n)).toBe("−82.51%");
  });
});

describe("overFair", () => {
  it("uses a percentage for small overcharges and a multiple for large ones", () => {
    expect(overFair(1_100n, 1_000n)).toBe("10.0% over fair");
    expect(overFair(25n, 10n)).toBe("2.5× fair");
    expect(overFair(2_590n, 10n)).toBe("259× fair");
    expect(overFair(2_916_700n, 1_000n)).toBe("2,917× fair");
  });
});

describe("labels", () => {
  it("pads invoice numbers and shortens addresses", () => {
    expect(invoiceNumber(12n)).toBe("0012");
    expect(invoiceNumber(12345n)).toBe("12345");
    expect(shortAddress("GDYX7AEZUQ7KPM6I4CXNPFBEO6SO3GCSP7S73RIUR2WEXY4XZXE5DJLM")).toBe("GDYX…DJLM");
  });
});

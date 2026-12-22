import { describe, expect, it } from "vitest";
import { asked, LIMIT, overBy, overMarket, overpaid, PAR, place, signed, type Quote } from "./scale";

const quote = (amountIn: bigint, fair: bigint): Quote => ({
  amount_in: amountIn,
  fair_in: fair,
  deviation_bps: ((amountIn - fair) * 10_000n) / fair,
  oldest_price_at: 0n,
  within_guard: amountIn * 10_000n <= fair * 10_100n,
});

describe("par scale", () => {
  it("puts the market price left of centre and the 1% limit to its right", () => {
    expect(PAR).toBeCloseTo(35.25);
    expect(LIMIT).toBeCloseTo(54.75);
  });

  it("clamps quotes below the floor and parks anything past the break at the end", () => {
    expect(place(-9)).toBe(6);
    expect(place(2.5)).toBeCloseTo(84);
    expect(place(1011)).toBe(94);
  });

  it("describes small gaps in percent and large ones as a multiple of market", () => {
    expect(overBy(quote(90_514_424_000n, 90_128_425_000n))).toBe("+0.42%");
    expect(overBy(quote(1_002_136_367_000n, 90_128_425_000n))).toBe("11× market");
    expect(overMarket(quote(1_150_700_000n, 1_000_000_000n))).toBe("15.07% over market");
    expect(overMarket(quote(1_002_136_367_000n, 90_128_425_000n))).toBe("11× market");
  });

  it("signs deviations with a real minus", () => {
    expect(signed(-16n)).toBe("−0.16%");
    expect(signed(0n)).toBe("0.00%");
    expect(signed(43n)).toBe("+0.43%");
  });

  it("rounds the asked amount up to the cent", () => {
    expect(asked(90_514_424_000n)).toBe(9051.45);
  });

  it("values the overcharge in the merchant's currency", () => {
    // 1,000 USDC paid with XLM at 15% over market costs 150 USDC more.
    expect(overpaid(quote(1_150_000_000n, 1_000_000_000n), 10_000_000_000n)).toBe(1_500_000_000n);
  });
});

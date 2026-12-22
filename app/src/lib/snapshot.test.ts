import { describe, expect, it } from "vitest";
import { COMPARED_AMOUNT, COMPARED_PAIRS } from "./market";
import { snapshotCheck } from "./snapshot";

describe("snapshot", () => {
  it("has a recorded check for every compared payment", () => {
    for (const { out, pay } of COMPARED_PAIRS) expect(snapshotCheck(out, pay, COMPARED_AMOUNT)).not.toBeNull();
  });

  it("only stands in for the exact payment it recorded", () => {
    expect(snapshotCheck("USDC", "XLM", COMPARED_AMOUNT + 1n)).toBeNull();
  });

  it("judges recorded quotes with the live rule", () => {
    const check = snapshotCheck("USDC", "XLM", COMPARED_AMOUNT)!;
    for (const r of check.routes.filter((r) => r.quote)) {
      const q = r.quote!;
      expect(q.within_guard).toBe(q.amount_in * 10_000n <= check.fair * 10_100n);
    }
  });
});

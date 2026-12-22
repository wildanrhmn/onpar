import { Errors } from "../contract/onpar";
import { describe, expect, it } from "vitest";
import { explain, friendly } from "./messages";

describe("explain", () => {
  it("names contract errors from the simulation text", () => {
    expect(explain(new Error("HostError: Error(Contract, #8)\nEvent log ..."))).toBe("PriceGuard");
    expect(explain("Error(Contract, #6)")).toBe("StalePrice");
  });

  it("falls back to the first line for anything else", () => {
    expect(explain(new Error("Error(Contract, #99)\ndetails"))).toBe("Error(Contract, #99)");
    expect(explain(new Error("network down\nstack"))).toBe("network down");
  });
});

describe("friendly", () => {
  it("turns contract errors into sentences a payer can act on", () => {
    expect(friendly(new Error("Error(Contract, #4)"))).toMatch(/expired/);
    expect(friendly(new Error("Error(Contract, #8)"))).toMatch(/above the fair price/);
    expect(friendly(new Error("Error(Contract, #14)"))).toMatch(/no liquidity/);
  });

  it("recognises a wallet rejection", () => {
    expect(friendly(new Error("User rejected the request"))).toBe("You cancelled the request in your wallet.");
  });

  it("uses the caller's fallback for unknown errors", () => {
    expect(friendly(new Error("boom"))).toMatch(/nothing was paid/);
    expect(friendly(new Error("boom"), "The link wasn't created.")).toBe("The link wasn't created.");
  });
});

describe("contract errors", () => {
  // Only the operator can hit these, from the CLI.
  const adminOnly = new Set(["InvalidGuard", "NoPendingAdmin"]);

  it("each has its own sentence for payers and merchants", () => {
    for (const [code, { message }] of Object.entries(Errors)) {
      if (adminOnly.has(message)) continue;
      const text = friendly(new Error(`HostError: Error(Contract, #${code})`), "fallback");
      expect(text, message).not.toBe("fallback");
    }
  });
});

import { describe, expect, it } from "vitest";
import { tokenBySymbol } from "../config/testnet";
import { amountOf, defaultToken, invoiceLine, isExpired, parseInvoiceId } from "./invoice";

const USDC = tokenBySymbol("USDC").contract;
const EURC = tokenBySymbol("EURC").contract;
const XLM = tokenBySymbol("XLM").contract;
const invoice = { amount: 250_000_000n, token: EURC, reference: "", expires_at: 0n };

describe("parseInvoiceId", () => {
  it("accepts plain numbers only", () => {
    expect(parseInvoiceId("7")).toBe(7n);
    expect(parseInvoiceId("abc")).toBeNull();
    expect(parseInvoiceId("-1")).toBeNull();
    expect(parseInvoiceId(undefined)).toBeNull();
    expect(parseInvoiceId("99999999999999999999")).toBeNull();
  });
});

describe("invoice text", () => {
  it("formats the amount in the invoice currency", () => {
    expect(amountOf(invoice)).toBe("25.00 EURC");
  });

  it("joins number, reference and due date", () => {
    expect(invoiceLine(7n, { reference: "Order 418", expires_at: 0n })).toBe("Invoice 0007 · Order 418");
  });

  it("treats a zero expiry as never", () => {
    expect(isExpired({ expires_at: 0n }, 2_000_000_000)).toBe(false);
    expect(isExpired({ expires_at: 100n }, 101)).toBe(true);
  });
});

describe("defaultToken", () => {
  it("pays in the invoice currency when the wallet covers it", () => {
    expect(defaultToken(invoice, { USDC: 0n, EURC: 300_000_000n, XLM: 0n })).toBe(EURC);
  });

  it("offers a currency the wallet holds when it can't", () => {
    expect(defaultToken(invoice, { USDC: 0n, EURC: 10n, XLM: 5_000_000_000n })).toBe(XLM);
  });

  it("offers XLM to an empty or unknown wallet", () => {
    expect(defaultToken(invoice, null)).toBe(XLM);
    expect(defaultToken(invoice, { USDC: 0n, EURC: 0n, XLM: 0n })).toBe(XLM);
  });

  it("offers another currency when the invoice itself is in XLM", () => {
    expect(defaultToken({ ...invoice, token: XLM }, null)).toBe(USDC);
  });
});

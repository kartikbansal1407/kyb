import { describe, expect, it } from "vitest";
import {
  isPaymentDirectionAllowed,
  normalPaymentDirection,
  normalizeGstin,
  normalizePartyName
} from "../src/lib/party-logic";

describe("party helpers", () => {
  it("normalizes party names for duplicate checks", () => {
    expect(normalizePartyName("  Sharma   Traders ")).toBe("sharma traders");
    expect(normalizePartyName("Verma & Sons")).toBe("verma & sons");
  });

  it("normalizes optional GSTIN values", () => {
    expect(normalizeGstin("  ")).toBeNull();
    expect(normalizeGstin(" 27abcde1234f1z5 ")).toBe("27ABCDE1234F1Z5");
  });

  it("uses the normal payment direction unless marked as a refund", () => {
    expect(normalPaymentDirection("CUSTOMER")).toBe("IN");
    expect(normalPaymentDirection("SUPPLIER")).toBe("OUT");
    expect(isPaymentDirectionAllowed("CUSTOMER", "IN", false)).toBe(true);
    expect(isPaymentDirectionAllowed("CUSTOMER", "OUT", false)).toBe(false);
    expect(isPaymentDirectionAllowed("CUSTOMER", "OUT", true)).toBe(true);
    expect(isPaymentDirectionAllowed("SUPPLIER", "IN", false)).toBe(false);
    expect(isPaymentDirectionAllowed("SUPPLIER", "IN", true)).toBe(true);
  });
});

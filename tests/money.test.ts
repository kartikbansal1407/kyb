import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import {
  computeLine,
  computedRoundOff,
  grandTotalWithRoundOff,
  isIntraState,
  round2
} from "../src/lib/money";

const D = (value: string | number) => new Decimal(value);

describe("GST line maths", () => {
  it("computes exclusive intra-state CGST + SGST with per-line rounding", () => {
    const line = computeLine({
      quantity: D("2"),
      price: D("100.00"),
      gstRate: "EIGHTEEN",
      isGst: true,
      pricesIncludeGst: false,
      intraState: true
    });
    expect(line.taxableValue.toFixed(2)).toBe("200.00");
    expect(line.cgst.toFixed(2)).toBe("18.00");
    expect(line.sgst.toFixed(2)).toBe("18.00");
    expect(line.igst.toFixed(2)).toBe("0.00");
    expect(line.lineTotal.toFixed(2)).toBe("236.00");
  });

  it("uses IGST when inter-state", () => {
    const line = computeLine({
      quantity: D("2"),
      price: D("100.00"),
      gstRate: "EIGHTEEN",
      isGst: true,
      pricesIncludeGst: false,
      intraState: false
    });
    expect(line.cgst.toFixed(2)).toBe("0.00");
    expect(line.sgst.toFixed(2)).toBe("0.00");
    expect(line.igst.toFixed(2)).toBe("36.00");
    expect(line.lineTotal.toFixed(2)).toBe("236.00");
  });

  it("back-calculates taxable value when price includes GST", () => {
    const line = computeLine({
      quantity: D("1"),
      price: D("118.00"),
      gstRate: "EIGHTEEN",
      isGst: true,
      pricesIncludeGst: true,
      intraState: true
    });
    expect(line.taxableValue.toFixed(2)).toBe("100.00");
    expect(line.cgst.toFixed(2)).toBe("9.00");
    expect(line.sgst.toFixed(2)).toBe("9.00");
    expect(line.lineTotal.toFixed(2)).toBe("118.00");
  });

  it("treats non-GST bills as no tax regardless of rate", () => {
    const line = computeLine({
      quantity: D("3"),
      price: D("50.00"),
      gstRate: "EIGHTEEN",
      isGst: false,
      pricesIncludeGst: true,
      intraState: true
    });
    expect(line.taxableValue.toFixed(2)).toBe("150.00");
    expect(line.cgst.toFixed(2)).toBe("0.00");
    expect(line.sgst.toFixed(2)).toBe("0.00");
    expect(line.igst.toFixed(2)).toBe("0.00");
    expect(line.lineTotal.toFixed(2)).toBe("150.00");
  });

  it("rounds half up to two decimals per line", () => {
    const line = computeLine({
      quantity: D("1"),
      price: D("99.99"),
      gstRate: "FIVE",
      isGst: true,
      pricesIncludeGst: false,
      intraState: false
    });
    expect(line.taxableValue.toFixed(2)).toBe("99.99");
    expect(line.igst.toFixed(2)).toBe("5.00");
    expect(line.lineTotal.toFixed(2)).toBe("104.99");
  });
});

describe("bill round off", () => {
  it("rounds the sale total to the nearest rupee and stores the difference", () => {
    const lines = [computeLine({
      quantity: D("1"),
      price: D("100.40"),
      gstRate: "ZERO",
      isGst: false,
      pricesIncludeGst: false,
      intraState: true
    })];
    expect(computedRoundOff(lines).toFixed(2)).toBe("-0.40");
    expect(grandTotalWithRoundOff(lines, computedRoundOff(lines)).toFixed(2)).toBe("100.00");
  });

  it("handles half-rupee values round half up", () => {
    const lines = [computeLine({
      quantity: D("1"),
      price: D("100.50"),
      gstRate: "ZERO",
      isGst: false,
      pricesIncludeGst: false,
      intraState: true
    })];
    expect(computedRoundOff(lines).toFixed(2)).toBe("0.50");
    expect(grandTotalWithRoundOff(lines, computedRoundOff(lines)).toFixed(2)).toBe("101.00");
  });

  it("accepts an edited purchase round off", () => {
    const lines = [computeLine({
      quantity: D("1"),
      price: D("100.00"),
      gstRate: "ZERO",
      isGst: false,
      pricesIncludeGst: false,
      intraState: true
    })];
    expect(grandTotalWithRoundOff(lines, D("0.75")).toFixed(2)).toBe("100.75");
  });
});

describe("state matching", () => {
  it("ignores case and repeated spaces", () => {
    expect(isIntraState("  Maharashtra ", "maharashtra")).toBe(true);
    expect(isIntraState("Maharashtra", "Karnataka")).toBe(false);
  });
});

describe("round2", () => {
  it("rounds half up", () => {
    expect(round2(D("1.005")).toFixed(2)).toBe("1.01");
    expect(round2(D("1.004")).toFixed(2)).toBe("1.00");
  });
});

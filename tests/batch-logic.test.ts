import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import {
  batchMovements,
  computeLabourCost,
  reversalMovements
} from "../src/lib/batch-logic";
import { assertAvailable, netChanges } from "../src/lib/stock-logic";

describe("batch labour cost snapshot", () => {
  it("computes qtyMade x pieceRate with two decimals", () => {
    expect(computeLabourCost("10", "45.00").toFixed(2)).toBe("450.00");
    expect(computeLabourCost(new Decimal("3"), new Decimal("12.35")).toFixed(2)).toBe("37.05");
    expect(computeLabourCost("1", "0.50").toFixed(2)).toBe("0.50");
  });
});

describe("batch stock movements", () => {
  const materials = [
    { materialId: "m1", quantityUsed: "2.500" },
    { materialId: "m2", quantityUsed: "4" }
  ];

  it("uses raw materials and outputs finished pieces", () => {
    const movements = batchMovements("p1", "12", materials);
    expect(movements).toHaveLength(3);
    expect(movements[0]).toMatchObject({ materialId: "m1", reason: "PRODUCTION_USE" });
    expect(movements[0].change.toFixed(3)).toBe("-2.500");
    expect(movements[1].change.toFixed(3)).toBe("-4.000");
    expect(movements[2]).toMatchObject({ productId: "p1", reason: "PRODUCTION_OUTPUT" });
    expect(movements[2].change.toFixed(3)).toBe("12.000");
  });

  it("reversals cancel the original movements", () => {
    const movements = batchMovements("p1", "12", materials);
    const reversed = reversalMovements(movements);
    expect(reversed.every((entry) => entry.reason === "REVERSAL")).toBe(true);
    const net = netChanges([...movements, ...reversed]);
    for (const value of net.values()) expect(value.isZero()).toBe(true);
  });

  it("blocks a batch that would use more raw material than is available", () => {
    const current = new Map([
      ["material:m1", new Decimal("2.000")],
      ["material:m2", new Decimal("10")],
      ["product:p1", new Decimal("0")]
    ]);
    const movements = batchMovements("p1", "12", materials);
    expect(() => assertAvailable(current, movements)).toThrow(/below zero/);
  });

  it("allows a batch when enough stock exists", () => {
    const current = new Map([
      ["material:m1", new Decimal("2.500")],
      ["material:m2", new Decimal("4")],
      ["product:p1", new Decimal("0")]
    ]);
    const movements = batchMovements("p1", "12", materials);
    expect(() => assertAvailable(current, movements)).not.toThrow();
  });
});

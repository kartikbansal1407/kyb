import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import {
  assertAvailable,
  netChanges,
  normalizeEntries,
  reverseEntries,
  StockError,
  stockKey
} from "../src/lib/stock-logic";

const D = (value: string | number) => new Decimal(value);

describe("stock availability", () => {
  it("allows reductions up to the available quantity", () => {
    const current = new Map([[stockKey({ materialId: "m1" }), D("10")]]);
    expect(() => assertAvailable(current, [{ materialId: "m1", change: D("-10") }])).not.toThrow();
    expect(() => assertAvailable(current, [{ materialId: "m1", change: D("-10.001") }])).toThrow(StockError);
  });

  it("blocks negative stock when two sales together oversell", () => {
    const current = new Map([[stockKey({ productId: "p1" }), D("5")]]);
    // Each sale of 3 is fine alone, but not together.
    expect(() => assertAvailable(current, [{ productId: "p1", change: D("-3") }])).not.toThrow();
    expect(() => assertAvailable(current, [
      { productId: "p1", change: D("-3") },
      { productId: "p1", change: D("-3") }
    ])).toThrow(StockError);
  });

  it("treats reversal plus replacement edit as a net change", () => {
    // Current stock already includes the old sale of 4 (out of 10 ordered).
    const current = new Map([[stockKey({ productId: "p1" }), D("6")]]);
    const reversal = reverseEntries([{ productId: "p1", change: D("-4") }]);
    // New edit reduces the sale to 2, so net is +2 -> stock 8.
    const replacement = [{ productId: "p1", change: D("-2") }];
    expect(() => assertAvailable(current, [...reversal, ...replacement])).not.toThrow();
    const delta = netChanges([...reversal, ...replacement]);
    expect(delta.get(stockKey({ productId: "p1" }))?.toString()).toBe("2");
  });

  it("reversal alone restores stock (soft delete)", () => {
    const current = new Map([[stockKey({ productId: "p1" }), D("6")]]);
    const reversal = reverseEntries([{ productId: "p1", change: D("-4") }]);
    expect(() => assertAvailable(current, reversal)).not.toThrow();
    expect(netChanges(reversal).get(stockKey({ productId: "p1" }))?.toString()).toBe("4");
  });

  it("rejects entries with both or neither target, and zero changes", () => {
    expect(() => normalizeEntries([{ materialId: "m1", productId: "p1", change: D("1") }])).toThrow(StockError);
    expect(() => normalizeEntries([{ change: D("1") }])).toThrow(StockError);
    expect(() => normalizeEntries([{ materialId: "m1", change: D("0") }])).toThrow(StockError);
  });
});

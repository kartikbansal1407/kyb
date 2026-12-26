import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import {
  finishedStockValuation,
  liveProductCost,
  recipeArchiveConflict,
  recipeQuantities,
  snapshotBatchCost
} from "../src/lib/costing-logic";

describe("live product cost", () => {
  it("adds material with wastage, labour and active misc costs", () => {
    const cost = liveProductCost({
      sellingPrice: "400",
      pieceRate: "25",
      recipe: [
        { materialId: "m1", name: "Bamboo", unit: "KG", qtyPerPiece: "2", wastagePercent: "10", rate: "100" },
        { materialId: "m2", name: "Wire", unit: "PIECE", qtyPerPiece: "3", wastagePercent: "0", rate: "5" }
      ],
      miscCosts: [
        { name: "Packaging", amountPerPiece: "5" },
        { name: "Tape", amountPerPiece: "2.50" }
      ]
    });

    expect(cost.rawMaterial.toFixed(2)).toBe("235.00");
    expect(cost.labour.toFixed(2)).toBe("25.00");
    expect(cost.miscellaneous.toFixed(2)).toBe("7.50");
    expect(cost.costPerPiece.toFixed(2)).toBe("267.50");
    expect(cost.margin.toFixed(2)).toBe("132.50");
    expect(cost.marginPercent.toFixed(2)).toBe("33.13");
    expect(cost.missingRateMaterials).toEqual([]);
  });

  it("flags missing rates and excludes unknown material cost", () => {
    const cost = liveProductCost({
      sellingPrice: "100",
      pieceRate: "10",
      recipe: [
        { materialId: "m1", name: "Bamboo", unit: "KG", qtyPerPiece: "2", wastagePercent: "0", rate: null },
        { materialId: "m2", name: "Wire", unit: "PIECE", qtyPerPiece: "1", wastagePercent: "0", rate: "5" }
      ],
      miscCosts: []
    });

    expect(cost.missingRateMaterials).toEqual(["Bamboo"]);
    expect(cost.lines[0]!.cost).toBeNull();
    expect(cost.rawMaterial.toFixed(2)).toBe("5.00");
    expect(cost.costPerPiece.toFixed(2)).toBe("15.00");
  });
});

describe("recipe quantities", () => {
  it("rounds KG/METRE use to 3 decimals and PIECE use up to whole pieces", () => {
    const rows = recipeQuantities("10", [
      { materialId: "m1", name: "Bamboo", unit: "KG", qtyPerPiece: "0.3333", wastagePercent: "10" },
      { materialId: "m2", name: "Wire", unit: "PIECE", qtyPerPiece: "2", wastagePercent: "2.5" }
    ]);

    expect(rows[0]!.net.toFixed(3)).toBe("3.333");
    expect(rows[0]!.quantityUsed.toFixed(3)).toBe("3.666");
    expect(rows[0]!.wastage.toFixed(3)).toBe("0.333");
    expect(rows[1]!.net.toFixed(0)).toBe("20");
    expect(rows[1]!.quantityUsed.toFixed(0)).toBe("21");
    expect(rows[1]!.wastage.toFixed(0)).toBe("1");
  });
});

describe("batch cost snapshots", () => {
  it("computes batch material, labour, misc and per-piece cost", () => {
    const cost = snapshotBatchCost({
      qtyMade: "10",
      labourPerPiece: "25",
      materials: [
        { quantityUsed: "3.666", unitRate: "100" },
        { quantityUsed: "21", unitRate: "2" },
        { quantityUsed: "1", unitRate: null }
      ],
      miscCosts: [
        { name: "Packaging", amountPerPiece: "5" },
        { name: "Tape", amountPerPiece: "2.50" }
      ]
    });

    expect(cost.materialCost.toFixed(2)).toBe("408.60");
    expect(cost.labourCost.toFixed(2)).toBe("250.00");
    expect(cost.miscCost.toFixed(2)).toBe("75.00");
    expect(cost.totalCost.toFixed(2)).toBe("733.60");
    expect(cost.costPerPiece.toFixed(2)).toBe("73.36");
    expect(cost.hasMissingRate).toBe(true);
    expect(cost.miscLines[1]!.total.toFixed(2)).toBe("25.00");
  });

  it("changes with pieces but keeps the saved per-piece snapshot and rate", () => {
    const first = snapshotBatchCost({
      qtyMade: "10",
      labourPerPiece: new Decimal("250").div(10),
      materials: [{ quantityUsed: "20", unitRate: "100" }],
      miscCosts: [{ name: "Packaging", amountPerPiece: "5" }]
    });
    const second = snapshotBatchCost({
      qtyMade: "20",
      labourPerPiece: new Decimal("250").div(10),
      materials: [{ quantityUsed: "40", unitRate: "100" }],
      miscCosts: [{ name: "Packaging", amountPerPiece: "5" }]
    });

    expect(first.costPerPiece.toFixed(2)).toBe("230.00");
    expect(second.costPerPiece.toFixed(2)).toBe("230.00");
    expect(second.totalCost.toFixed(2)).toBe("4600.00");
  });
});

describe("finished stock valuation", () => {
  it("weights batch and opening cost by pieces", () => {
    const value = finishedStockValuation({
      quantity: "12",
      batches: [
        { qtyMade: "10", totalCost: "500", hasMissingRate: false },
        { qtyMade: "10", totalCost: "300", hasMissingRate: true }
      ],
      openings: [{ change: "5", unitRate: "40" }],
      liveCostPerPiece: "999",
      liveMissingRate: false
    });

    expect(value.averageCostPerPiece!.toFixed(2)).toBe("40.00");
    expect(value.value.toFixed(2)).toBe("480.00");
    expect(value.source).toBe("batches");
    expect(value.incomplete).toBe(true);
  });

  it("uses opening cost when there are no batches", () => {
    const value = finishedStockValuation({
      quantity: "5",
      batches: [],
      openings: [{ change: "5", unitRate: "40" }],
      liveCostPerPiece: "999",
      liveMissingRate: false
    });

    expect(value.averageCostPerPiece!.toFixed(2)).toBe("40.00");
    expect(value.value.toFixed(2)).toBe("200.00");
    expect(value.source).toBe("opening");
    expect(value.incomplete).toBe(false);
  });

  it("falls back to live cost as estimated, or no rate", () => {
    const estimated = finishedStockValuation({
      quantity: "5",
      batches: [],
      openings: [],
      liveCostPerPiece: "30",
      liveMissingRate: false
    });
    const missing = finishedStockValuation({
      quantity: "5",
      batches: [],
      openings: [],
      liveCostPerPiece: "30",
      liveMissingRate: true
    });

    expect(estimated.value.toFixed(2)).toBe("150.00");
    expect(estimated.source).toBe("estimated");
    expect(estimated.incomplete).toBe(true);
    expect(missing.value.toFixed(2)).toBe("0.00");
    expect(missing.source).toBe("no-rate");
  });
});

describe("recipe archive guard", () => {
  it("blocks a material used by an active product with product names", () => {
    expect(recipeArchiveConflict([])).toBeNull();
    expect(recipeArchiveConflict([{ name: "Mat", color: "Black" }])).toContain("Mat — Black");
  });
});

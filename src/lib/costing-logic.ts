import Decimal from "decimal.js";
import { round2, round3 } from "./money";

export interface LiveRecipeLine {
  materialId: string;
  name: string;
  unit: string;
  qtyPerPiece: Decimal.Value;
  wastagePercent: Decimal.Value;
  rate: Decimal.Value | null;
}

export interface ProductMiscCostLine {
  name: string;
  amountPerPiece: Decimal.Value;
}

export interface LiveProductCostInput {
  sellingPrice: Decimal.Value;
  pieceRate: Decimal.Value;
  recipe: LiveRecipeLine[];
  miscCosts: ProductMiscCostLine[];
}

export interface LiveProductCostLine extends LiveRecipeLine {
  rate: Decimal | null;
  cost: Decimal | null;
}

export interface LiveProductCost {
  lines: LiveProductCostLine[];
  rawMaterial: Decimal;
  labour: Decimal;
  miscellaneous: Decimal;
  costPerPiece: Decimal;
  margin: Decimal;
  marginPercent: Decimal;
  missingRateMaterials: string[];
  miscLines: Array<{ name: string; amountPerPiece: Decimal }>;
}

export function liveProductCost(input: LiveProductCostInput): LiveProductCost {
  const lines = input.recipe.map((line) => {
    const rate = line.rate === null ? null : new Decimal(line.rate);
    const cost = rate === null
      ? null
      : round2(
          new Decimal(line.qtyPerPiece)
            .times(new Decimal(1).plus(new Decimal(line.wastagePercent).div(100)))
            .times(rate)
        );
    return { ...line, rate, cost };
  });
  const rawMaterial = lines.reduce((sum, line) => line.cost ? sum.plus(line.cost) : sum, new Decimal(0));
  const labour = round2(new Decimal(input.pieceRate));
  const miscLines = input.miscCosts.map((line) => ({
    name: line.name,
    amountPerPiece: round2(new Decimal(line.amountPerPiece))
  }));
  const miscellaneous = miscLines.reduce((sum, line) => sum.plus(line.amountPerPiece), new Decimal(0));
  const costPerPiece = rawMaterial.plus(labour).plus(miscellaneous);
  const sellingPrice = new Decimal(input.sellingPrice);
  const margin = round2(sellingPrice.minus(costPerPiece));
  const marginPercent = sellingPrice.gt(0)
    ? margin.div(sellingPrice).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    : new Decimal(0);
  return {
    lines,
    rawMaterial,
    labour,
    miscellaneous,
    costPerPiece,
    margin,
    marginPercent,
    missingRateMaterials: lines.filter((line) => line.rate === null).map((line) => line.name),
    miscLines
  };
}

export interface RecipeQuantityLine {
  materialId: string;
  name: string;
  unit: string;
  qtyPerPiece: Decimal.Value;
  wastagePercent: Decimal.Value;
}

export interface RecipeQuantityResult extends RecipeQuantityLine {
  net: Decimal;
  quantityUsed: Decimal;
  wastage: Decimal;
}

export function recipeQuantities(qtyMade: Decimal.Value, lines: RecipeQuantityLine[]): RecipeQuantityResult[] {
  const qty = new Decimal(qtyMade);
  return lines.map((line) => {
    const net = round3(qty.times(line.qtyPerPiece));
    const rawUsed = net.times(new Decimal(1).plus(new Decimal(line.wastagePercent).div(100)));
    const quantityUsed = line.unit === "PIECE"
      ? rawUsed.toDecimalPlaces(0, Decimal.ROUND_UP)
      : round3(rawUsed);
    return {
      ...line,
      net,
      quantityUsed,
      wastage: quantityUsed.minus(net)
    };
  });
}

export interface BatchCostMaterialLine {
  quantityUsed: Decimal.Value;
  unitRate: Decimal.Value | null;
}

export interface SnapshotBatchCostInput {
  qtyMade: Decimal.Value;
  labourPerPiece: Decimal.Value;
  materials: BatchCostMaterialLine[];
  miscCosts: ProductMiscCostLine[];
}

export interface SnapshotBatchCost {
  materialCost: Decimal;
  labourCost: Decimal;
  miscCost: Decimal;
  totalCost: Decimal;
  costPerPiece: Decimal;
  hasMissingRate: boolean;
  materialLineCosts: Decimal[];
  miscLines: Array<{ name: string; amountPerPiece: Decimal; total: Decimal }>;
}

export function snapshotBatchCost(input: SnapshotBatchCostInput): SnapshotBatchCost {
  const qty = new Decimal(input.qtyMade);
  let hasMissingRate = false;
  const materialLineCosts = input.materials.map((line) => {
    if (line.unitRate === null) {
      hasMissingRate = true;
      return new Decimal(0);
    }
    return round2(new Decimal(line.quantityUsed).times(line.unitRate));
  });
  const materialCost = materialLineCosts.reduce((sum, cost) => sum.plus(cost), new Decimal(0));
  const labourCost = round2(qty.times(input.labourPerPiece));
  const miscLines = input.miscCosts.map((line) => ({
    name: line.name,
    amountPerPiece: round2(new Decimal(line.amountPerPiece)),
    total: round2(qty.times(new Decimal(line.amountPerPiece)))
  }));
  const miscCost = miscLines.reduce((sum, line) => sum.plus(line.total), new Decimal(0));
  const totalCost = materialCost.plus(labourCost).plus(miscCost);
  return {
    materialCost,
    labourCost,
    miscCost,
    totalCost,
    costPerPiece: round2(totalCost.div(qty)),
    hasMissingRate,
    materialLineCosts,
    miscLines
  };
}

export function labourPerPieceFromSnapshot(labourCost: Decimal.Value, qtyMade: Decimal.Value): Decimal {
  return new Decimal(labourCost).div(qtyMade);
}

export interface FinishedStockValuationInput {
  quantity: Decimal.Value;
  batches: Array<{
    qtyMade: Decimal.Value;
    totalCost: Decimal.Value;
    hasMissingRate: boolean;
  }>;
  openings: Array<{
    change: Decimal.Value;
    unitRate: Decimal.Value;
  }>;
  liveCostPerPiece: Decimal.Value;
  liveMissingRate: boolean;
}

export type FinishedStockValueSource = "batches" | "opening" | "estimated" | "no-rate";

export interface FinishedStockValuation {
  averageCostPerPiece: Decimal | null;
  value: Decimal;
  source: FinishedStockValueSource;
  incomplete: boolean;
}

export function finishedStockValuation(input: FinishedStockValuationInput): FinishedStockValuation {
  const batchQty = input.batches.reduce((sum, batch) => sum.plus(batch.qtyMade), new Decimal(0));
  const batchValue = input.batches.reduce((sum, batch) => sum.plus(batch.totalCost), new Decimal(0));
  const openingQty = input.openings.reduce((sum, opening) => sum.plus(opening.change), new Decimal(0));
  const openingValue = input.openings.reduce(
    (sum, opening) => sum.plus(new Decimal(opening.change).times(opening.unitRate)),
    new Decimal(0)
  );
  const totalQty = batchQty.plus(openingQty);
  const hasHistory = input.batches.length > 0 || input.openings.length > 0;

  if (hasHistory && totalQty.gt(0)) {
    const average = batchValue.plus(openingValue).div(totalQty);
    return {
      averageCostPerPiece: average,
      value: round2(new Decimal(input.quantity).times(average)),
      source: input.batches.length > 0 ? "batches" : "opening",
      incomplete: input.batches.some((batch) => batch.hasMissingRate)
    };
  }

  if (input.liveMissingRate) {
    return {
      averageCostPerPiece: null,
      value: new Decimal(0),
      source: "no-rate",
      incomplete: true
    };
  }

  const live = new Decimal(input.liveCostPerPiece);
  return {
    averageCostPerPiece: live,
    value: round2(new Decimal(input.quantity).times(live)),
    source: "estimated",
    incomplete: true
  };
}


export function recipeArchiveConflict(products: Array<{ name: string; color: string }>): string | null {
  if (products.length === 0) return null;
  const names = products.map((product) => `${product.name} — ${product.color}`);
  return `This material is used in active product recipes: ${names.join(", ")}. Remove it from those recipes first.`;
}

import Decimal from "decimal.js";

export type BatchMovementReason = "PRODUCTION_USE" | "PRODUCTION_OUTPUT" | "REVERSAL";

export interface BatchMovement {
  materialId?: string;
  productId?: string;
  change: Decimal;
  reason: BatchMovementReason;
}

export interface BatchMaterialLine {
  materialId: string;
  quantityUsed: Decimal.Value;
}

/** Labour cost is snapshotted at batch save time: qtyMade x product.pieceRate. */
export function computeLabourCost(qtyMade: Decimal.Value, pieceRate: Decimal.Value): Decimal {
  return new Decimal(qtyMade).mul(pieceRate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/** Stock movements for a batch: -quantityUsed per material, +qtyMade for the product. */
export function batchMovements(
  productId: string,
  qtyMade: Decimal.Value,
  materials: BatchMaterialLine[]
): BatchMovement[] {
  return [
    ...materials.map((material) => ({
      materialId: material.materialId,
      change: new Decimal(material.quantityUsed).negated(),
      reason: "PRODUCTION_USE" as const
    })),
    { productId, change: new Decimal(qtyMade), reason: "PRODUCTION_OUTPUT" as const }
  ];
}

/** Reversal movements cancel previous movements and always use the REVERSAL reason. */
export function reversalMovements(movements: BatchMovement[]): BatchMovement[] {
  return movements.map((movement) => ({
    ...movement,
    change: movement.change.negated(),
    reason: "REVERSAL" as const
  }));
}

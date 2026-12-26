import "server-only";
import Decimal from "decimal.js";
import type { Prisma } from "@/generated/prisma/client";
import {
  assertAvailable,
  normalizeEntries,
  StockError,
  type StockEntry
} from "@/lib/stock-logic";

type Tx = Prisma.TransactionClient;

export type MovementReason =
  | "PURCHASE"
  | "SALE"
  | "PRODUCTION_USE"
  | "PRODUCTION_OUTPUT"
  | "ADJUSTMENT"
  | "REVERSAL";

export type MovementRefType = "PURCHASE" | "SALE" | "BATCH" | "ADJUSTMENT";

export interface MovementInput extends StockEntry {
  date: Date;
  reason: MovementReason;
  refType: MovementRefType;
  refId: string;
}

function uniqueIds(entries: StockEntry[], field: "materialId" | "productId"): string[] {
  const ids = new Set<string>();
  for (const entry of entries) {
    const value = entry[field];
    if (value) ids.add(value);
  }
  return [...ids].sort();
}

/** Locks affected RawMaterial and Product rows in a stable order. */
export async function lockStockItems(tx: Tx, entries: StockEntry[]): Promise<void> {
  const materialIds = uniqueIds(entries, "materialId");
  const productIds = uniqueIds(entries, "productId");
  for (const id of materialIds) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "RawMaterial" WHERE "id" = ${id}::uuid FOR UPDATE
    `;
    if (rows.length === 0) throw new StockError("UNKNOWN_ITEM", "A selected raw material does not exist.");
  }
  for (const id of productIds) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Product" WHERE "id" = ${id}::uuid FOR UPDATE
    `;
    if (rows.length === 0) throw new StockError("UNKNOWN_ITEM", "A selected product does not exist.");
  }
}

export async function currentStock(tx: Tx, entries: StockEntry[]): Promise<Map<string, Decimal>> {
  const result = new Map<string, Decimal>();
  const materialIds = uniqueIds(entries, "materialId");
  const productIds = uniqueIds(entries, "productId");

  if (materialIds.length > 0) {
    const rows = await tx.stockMovement.groupBy({
      by: ["materialId"],
      where: { materialId: { in: materialIds } },
      _sum: { change: true }
    });
    for (const row of rows) {
      if (row.materialId) {
        result.set(`material:${row.materialId}`, new Decimal((row._sum.change ?? 0).toString()));
      }
    }
  }
  if (productIds.length > 0) {
    const rows = await tx.stockMovement.groupBy({
      by: ["productId"],
      where: { productId: { in: productIds } },
      _sum: { change: true }
    });
    for (const row of rows) {
      if (row.productId) {
        result.set(`product:${row.productId}`, new Decimal((row._sum.change ?? 0).toString()));
      }
    }
  }
  return result;
}

/** Locks the affected items, then verifies the entries would not oversell. */
export async function assertMovementsAllowed(tx: Tx, entries: StockEntry[]): Promise<void> {
  normalizeEntries(entries);
  await lockStockItems(tx, entries);
  const current = await currentStock(tx, entries);
  assertAvailable(current, entries);
}

/** Appends stock movements in the caller's transaction; never updates or deletes. */
export async function writeMovements(tx: Tx, movements: MovementInput[]): Promise<void> {
  const normalized = normalizeEntries(movements);
  if (normalized.length === 0) return;
  await tx.stockMovement.createMany({
    data: normalized.map((movement) => ({
      date: movement.date,
      materialId: movement.materialId ?? null,
      productId: movement.productId ?? null,
      change: movement.change,
      reason: movement.reason,
      refType: movement.refType,
      refId: movement.refId
    }))
  });
}

/** Locks, checks availability, then writes the movements in one transaction. */
export async function applyMovements(tx: Tx, movements: MovementInput[]): Promise<void> {
  await assertMovementsAllowed(tx, movements);
  await writeMovements(tx, movements);
}

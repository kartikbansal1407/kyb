import Decimal from "decimal.js";

export type StockErrorCode =
  | "INVALID_TARGET"
  | "ZERO_CHANGE"
  | "NEGATIVE_STOCK"
  | "UNKNOWN_ITEM";

export class StockError extends Error {
  readonly code: StockErrorCode;
  constructor(code: StockErrorCode, message: string) {
    super(message);
    this.name = "StockError";
    this.code = code;
  }
}

export interface StockEntry {
  materialId?: string | null;
  productId?: string | null;
  change: Decimal;
}

export function stockKey(entry: { materialId?: string | null; productId?: string | null }): string {
  return entry.materialId ? `material:${entry.materialId}` : `product:${entry.productId ?? ""}`;
}

export function normalizeEntries<T extends StockEntry>(entries: T[]): T[] {
  return entries.map((entry) => {
    const hasMaterial = Boolean(entry.materialId);
    const hasProduct = Boolean(entry.productId);
    if (hasMaterial === hasProduct) {
      throw new StockError("INVALID_TARGET", "A stock movement must target exactly one material or product.");
    }
    if (entry.change.isZero()) {
      throw new StockError("ZERO_CHANGE", "A stock change cannot be zero.");
    }
    return entry;
  });
}

export function netChanges(entries: StockEntry[]): Map<string, Decimal> {
  const result = new Map<string, Decimal>();
  for (const entry of entries) {
    const key = stockKey(entry);
    result.set(key, (result.get(key) ?? new Decimal(0)).plus(entry.change));
  }
  return result;
}

/** Throws when applying the entries would take any affected item below zero. */
export function assertAvailable(current: Map<string, Decimal>, entries: StockEntry[]): void {
  const deltas = netChanges(entries);
  for (const [key, delta] of deltas) {
    const existing = current.get(key) ?? new Decimal(0);
    if (existing.plus(delta).lt(0)) {
      throw new StockError("NEGATIVE_STOCK", "This change would make stock go below zero.");
    }
  }
}

export function reverseEntries<T extends StockEntry>(entries: T[]): Array<Omit<T, "change"> & { change: Decimal }> {
  return entries.map((entry) => ({ ...entry, change: entry.change.negated() }));
}

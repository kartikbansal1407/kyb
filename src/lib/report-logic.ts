import Decimal from "decimal.js";

export type OpeningBalanceSide = "THEY_OWE_ME" | "I_OWE_THEM";

export interface BucketAmounts {
  gst: Decimal.Value;
  nonGst: Decimal.Value;
}

/**
 * Opening balances use the same signed convention as the ledger:
 * positive means the party owes the business, negative means the business
 * owes the party. The stored balances are always non-negative.
 */
export function openingReceivable(side: OpeningBalanceSide, amounts: BucketAmounts): BucketAmounts {
  const sign = side === "THEY_OWE_ME" ? 1 : -1;
  return {
    gst: new Decimal(amounts.gst).times(sign),
    nonGst: new Decimal(amounts.nonGst).times(sign)
  };
}

export interface LedgerEntry {
  date: Date;
  createdAt: Date;
  description: string;
  ref: string | null;
  gstAmount: Decimal.Value;
  nonGstAmount: Decimal.Value;
}

export interface LedgerOpening {
  date: Date;
  gst: Decimal.Value;
  nonGst: Decimal.Value;
}

export interface LedgerRow {
  date: Date;
  description: string;
  ref: string | null;
  gstAmount: Decimal;
  nonGstAmount: Decimal;
  gstBalance: Decimal;
  nonGstBalance: Decimal;
}

/** Builds the ledger with the opening balance as the first row and running GST / non-GST balances. */
export function buildPartyLedger(opening: LedgerOpening, entries: LedgerEntry[]): LedgerRow[] {
  let gstBalance = new Decimal(opening.gst);
  let nonGstBalance = new Decimal(opening.nonGst);
  const rows: LedgerRow[] = [
    {
      date: opening.date,
      description: "Opening balance",
      ref: null,
      gstAmount: gstBalance,
      nonGstAmount: nonGstBalance,
      gstBalance,
      nonGstBalance
    }
  ];

  const sorted = [...entries].sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.createdAt.getTime() - b.createdAt.getTime()
  );
  for (const entry of sorted) {
    const gstAmount = new Decimal(entry.gstAmount);
    const nonGstAmount = new Decimal(entry.nonGstAmount);
    gstBalance = gstBalance.plus(gstAmount);
    nonGstBalance = nonGstBalance.plus(nonGstAmount);
    rows.push({
      date: entry.date,
      description: entry.description,
      ref: entry.ref,
      gstAmount,
      nonGstAmount,
      gstBalance,
      nonGstBalance
    });
  }
  return rows;
}

export function monthKey(dateOnly: Date): string {
  return `${dateOnly.getUTCFullYear()}-${String(dateOnly.getUTCMonth() + 1).padStart(2, "0")}`;
}

export interface GstItemInput {
  month: string;
  ratePercent: Decimal.Value;
  taxable: Decimal.Value;
  cgst: Decimal.Value;
  sgst: Decimal.Value;
  igst: Decimal.Value;
}

export interface GstSummaryRow {
  month: string;
  ratePercent: Decimal;
  taxable: Decimal;
  cgst: Decimal;
  sgst: Decimal;
  igst: Decimal;
  totalTax: Decimal;
}

/** Groups GST bill lines by month and rate, summing taxable value and each tax component. */
export function summarizeGst(items: GstItemInput[]): GstSummaryRow[] {
  const groups = new Map<string, GstSummaryRow>();
  for (const item of items) {
    const ratePercent = new Decimal(item.ratePercent);
    const key = `${item.month}|${ratePercent.toFixed(2)}`;
    const row = groups.get(key) ?? {
      month: item.month,
      ratePercent,
      taxable: new Decimal(0),
      cgst: new Decimal(0),
      sgst: new Decimal(0),
      igst: new Decimal(0),
      totalTax: new Decimal(0)
    };
    row.taxable = row.taxable.plus(item.taxable);
    row.cgst = row.cgst.plus(item.cgst);
    row.sgst = row.sgst.plus(item.sgst);
    row.igst = row.igst.plus(item.igst);
    row.totalTax = row.cgst.plus(row.sgst).plus(row.igst);
    groups.set(key, row);
  }
  return [...groups.values()].sort(
    (a, b) => a.month.localeCompare(b.month) || a.ratePercent.comparedTo(b.ratePercent)
  );
}

export interface WastageInput {
  materialId: string;
  name: string;
  unit: string;
  used: Decimal.Value;
  wastage: Decimal.Value;
}

export interface WastageSummaryRow {
  materialId: string;
  name: string;
  unit: string;
  used: Decimal;
  wastage: Decimal;
  wastePercent: Decimal;
}

export function summarizeWastage(rows: WastageInput[]): WastageSummaryRow[] {
  const groups = new Map<string, WastageSummaryRow>();
  for (const row of rows) {
    const item = groups.get(row.materialId) ?? {
      materialId: row.materialId,
      name: row.name,
      unit: row.unit,
      used: new Decimal(0),
      wastage: new Decimal(0),
      wastePercent: new Decimal(0)
    };
    item.used = item.used.plus(row.used);
    item.wastage = item.wastage.plus(row.wastage);
    groups.set(row.materialId, item);
  }
  const result = [...groups.values()];
  for (const row of result) {
    row.wastePercent = row.used.gt(0)
      ? row.wastage.div(row.used).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(0);
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}

export interface StockMovementInput {
  date: Date;
  createdAt: Date;
  change: Decimal.Value;
  reason: string;
  refType: string;
  refId: string;
}

export interface StockHistoryRow {
  date: Date;
  reason: string;
  refType: string;
  refId: string;
  change: Decimal;
  balance: Decimal;
}

/** Running stock balance for one item, oldest movement first. */
export function runningStock(movements: StockMovementInput[]): StockHistoryRow[] {
  const sorted = [...movements].sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.createdAt.getTime() - b.createdAt.getTime()
  );
  let balance = new Decimal(0);
  return sorted.map((movement) => {
    const change = new Decimal(movement.change);
    balance = balance.plus(change);
    return {
      date: movement.date,
      reason: movement.reason,
      refType: movement.refType,
      refId: movement.refId,
      change,
      balance
    };
  });
}

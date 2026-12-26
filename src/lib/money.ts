import Decimal from "decimal.js";

export type GstRateKey = "ZERO" | "FIVE" | "TWELVE" | "EIGHTEEN" | "TWENTY_EIGHT";

export const GST_RATE_PERCENT: Record<GstRateKey, number> = {
  ZERO: 0,
  FIVE: 5,
  TWELVE: 12,
  EIGHTEEN: 18,
  TWENTY_EIGHT: 28
};

export const GST_RATE_KEYS: GstRateKey[] = ["ZERO", "FIVE", "TWELVE", "EIGHTEEN", "TWENTY_EIGHT"];

const ZERO = new Decimal(0);

export function toDecimal(value: string | number | Decimal): Decimal {
  const result = value instanceof Decimal ? value : new Decimal(value);
  if (!result.isFinite()) throw new Error("A finite decimal value is required.");
  return result;
}

export function round2(value: Decimal): Decimal {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function round3(value: Decimal): Decimal {
  return value.toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
}

export function roundRupee(value: Decimal): Decimal {
  return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
}

export function gstPercent(rate: GstRateKey): number {
  return GST_RATE_PERCENT[rate];
}

export interface LineInput {
  quantity: Decimal;
  price: Decimal;
  gstRate: GstRateKey;
  isGst: boolean;
  pricesIncludeGst: boolean;
  intraState: boolean;
}

export interface LineTotals {
  taxableValue: Decimal;
  cgst: Decimal;
  sgst: Decimal;
  igst: Decimal;
  lineTotal: Decimal;
}

/**
 * Computes one bill line with per-line 2-decimal half-up rounding.
 * When pricesIncludeGst is true the typed price already contains tax, so the
 * taxable value is back-calculated and the tax is the difference.
 * Intra-state bills split tax into CGST + SGST; inter-state bills use IGST.
 */
export function computeLine(input: LineInput): LineTotals {
  if (input.quantity.lte(0)) throw new Error("Quantity must be greater than zero.");
  if (input.price.lte(0)) throw new Error("Price must be greater than zero.");

  const rate = input.isGst ? gstPercent(input.gstRate) : 0;
  const gross = round2(input.quantity.mul(input.price));

  if (rate === 0) {
    return {
      taxableValue: gross,
      cgst: ZERO,
      sgst: ZERO,
      igst: ZERO,
      lineTotal: gross
    };
  }

  const multiplier = new Decimal(1).plus(new Decimal(rate).div(100));
  const taxableValue = input.pricesIncludeGst
    ? round2(gross.div(multiplier))
    : gross;
  const lineTotal = input.pricesIncludeGst
    ? gross
    : round2(taxableValue.mul(multiplier));
  const taxTotal = lineTotal.minus(taxableValue);

  if (input.intraState) {
    const cgst = round2(taxTotal.div(2));
    const sgst = taxTotal.minus(cgst);
    return { taxableValue, cgst, sgst, igst: ZERO, lineTotal };
  }

  return { taxableValue, cgst: ZERO, sgst: ZERO, igst: taxTotal, lineTotal };
}

export function sumLineTotals(lines: LineTotals[]): Decimal {
  return lines.reduce((sum, line) => sum.plus(line.lineTotal), ZERO);
}

/**
 * Rounds the sum of line totals to the nearest rupee. The difference is the
 * round off that is stored on the bill. Sales use it directly; purchases may
 * override it within +/- 1.00.
 */
export function computedRoundOff(lines: LineTotals[]): Decimal {
  const total = sumLineTotals(lines);
  return roundRupee(total).minus(total);
}

export function grandTotalWithRoundOff(lines: LineTotals[], roundOff: Decimal): Decimal {
  return round2(sumLineTotals(lines).plus(roundOff));
}

export function isIntraState(businessState: string, otherState: string): boolean {
  return normalizeState(businessState) === normalizeState(otherState);
}

function normalizeState(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function decimalToNumberPlaces(value: Decimal, places: number): string {
  return value.toFixed(places);
}

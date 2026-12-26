import Decimal from "decimal.js";
import type { PartyType, PaymentDirection } from "./party-logic";
import { normalPaymentDirection } from "./party-logic";

export interface PartyDueInput {
  type: PartyType;
  openingGst: Decimal.Value;
  openingNonGst: Decimal.Value;
  openingSide: "THEY_OWE_ME" | "I_OWE_THEM";
  bills: { gst: Decimal.Value; nonGst: Decimal.Value };
  payments: Array<{
    amount: Decimal.Value;
    bucket: "GST" | "NON_GST";
    direction: PaymentDirection;
  }>;
}

export interface PartyDue {
  gst: Decimal;
  nonGst: Decimal;
  total: Decimal;
}

/**
 * Party due in two buckets. Normal-direction payments reduce the due; a
 * refund (opposite direction) increases it. The opening side sets the sign.
 */
export function partyDue(input: PartyDueInput): PartyDue {
  const sign = input.openingSide === "THEY_OWE_ME" ? 1 : -1;
  let gst = new Decimal(sign).times(input.openingGst).plus(input.bills.gst);
  let nonGst = new Decimal(sign).times(input.openingNonGst).plus(input.bills.nonGst);
  const normalDirection = normalPaymentDirection(input.type);
  for (const payment of input.payments) {
    const adjustment = payment.direction === normalDirection
      ? new Decimal(payment.amount).negated()
      : new Decimal(payment.amount);
    if (payment.bucket === "GST") gst = gst.plus(adjustment);
    else nonGst = nonGst.plus(adjustment);
  }
  return { gst, nonGst, total: gst.plus(nonGst) };
}

export interface RateInput {
  purchaseQty: Decimal.Value;
  purchaseValue: Decimal.Value;
  openingQty: Decimal.Value;
  openingValue: Decimal.Value;
}

/**
 * Weighted-average rate per unit from non-deleted purchases (taxable value,
 * excluding GST) plus OPENING adjustments with a unit rate.
 * Returns null when the material has no rate at all.
 */
export function weightedAverageRate(input: RateInput): Decimal | null {
  const quantity = new Decimal(input.purchaseQty).plus(input.openingQty);
  const value = new Decimal(input.purchaseValue).plus(input.openingValue);
  if (quantity.lte(0)) return null;
  return value.div(quantity);
}

export function stockValue(stockQty: Decimal.Value, rate: Decimal | null): Decimal {
  if (!rate) return new Decimal(0);
  return new Decimal(stockQty).times(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

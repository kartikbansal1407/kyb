import Decimal from "decimal.js";
import { addDays, labourPeriodFor, type LabourPeriod } from "./dates";

export function computePeriodDue(earned: Decimal.Value, paid: Decimal.Value): Decimal {
  return new Decimal(earned).minus(paid);
}

/** The most that can be paid now; zero when the period is already settled or overpaid. */
export function payableAmount(due: Decimal): Decimal {
  return due.gt(0) ? due.toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : new Decimal(0);
}

export type LabourPaymentCheck =
  | { ok: true }
  | { ok: false; error: string };

export function checkLabourPayment(amount: Decimal, due: Decimal): LabourPaymentCheck {
  if (due.lte(0)) {
    return { ok: false, error: "This period is already settled or overpaid." };
  }
  if (amount.lte(0)) {
    return { ok: false, error: "Enter an amount greater than zero." };
  }
  if (amount.gt(due) && amount.minus(due).gt(new Decimal("0.005"))) {
    return { ok: false, error: `Amount cannot exceed the due of ${due.toFixed(2)}.` };
  }
  return { ok: true };
}

/** The current labour period and up to `count - 1` earlier periods, newest first. */
export function recentLabourPeriods(today: Date, count: number): LabourPeriod[] {
  const periods: LabourPeriod[] = [];
  let cursor = today;
  for (let index = 0; index < Math.max(1, count); index += 1) {
    const period = labourPeriodFor(cursor);
    periods.push(period);
    cursor = addDays(period.start, -1);
  }
  return periods;
}

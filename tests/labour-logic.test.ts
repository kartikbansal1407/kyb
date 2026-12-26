import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { checkLabourPayment, computePeriodDue, payableAmount } from "../src/lib/labour-logic";
import { addDays, formatDateOnly, labourPeriodFor, parseDateOnly } from "../src/lib/dates";

function periodsBack(today: string, count: number): string[] {
  const result: string[] = [];
  let cursor = parseDateOnly(today);
  for (let index = 0; index < count; index += 1) {
    const period = labourPeriodFor(cursor);
    result.push(`${formatDateOnly(period.start)}..${formatDateOnly(period.end)}`);
    cursor = addDays(period.start, -1);
  }
  return result;
}

describe("labour due", () => {
  it("subtracts payments from earned labour", () => {
    expect(computePeriodDue("1000", "400").toFixed(2)).toBe("600.00");
    expect(computePeriodDue("1000", "1000").toFixed(2)).toBe("0.00");
  });

  it("keeps a negative due (overpaid) in its period", () => {
    expect(computePeriodDue("1000", "1200").toFixed(2)).toBe("-200.00");
    expect(payableAmount(new Decimal("-200")).toFixed(2)).toBe("0.00");
  });

  it("allows partial payments up to the due and blocks more", () => {
    const due = computePeriodDue("1000", "400");
    expect(checkLabourPayment(new Decimal("250"), due).ok).toBe(true);
    expect(checkLabourPayment(new Decimal("600"), due).ok).toBe(true);
    expect(checkLabourPayment(new Decimal("600.01"), due).ok).toBe(false);
    expect(checkLabourPayment(new Decimal("1"), new Decimal("0")).ok).toBe(false);
    expect(checkLabourPayment(new Decimal("1"), new Decimal("-5")).ok).toBe(false);
  });
});

describe("labour periods running back from today", () => {
  it("walks 1st-15th and 16th-end of month across a month boundary", () => {
    expect(periodsBack("2026-05-02", 3)).toEqual([
      "2026-05-01..2026-05-15",
      "2026-04-16..2026-04-30",
      "2026-04-01..2026-04-15"
    ]);
    expect(periodsBack("2026-03-01", 2)).toEqual([
      "2026-03-01..2026-03-15",
      "2026-02-16..2026-02-28"
    ]);
  });
});

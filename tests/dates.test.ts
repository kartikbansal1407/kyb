import { describe, expect, it } from "vitest";
import {
  dateOnlyFromInstant,
  financialYearLabel,
  financialYearStartDate,
  formatDateOnly,
  formatInvoiceNo,
  isLabourPeriodBoundary,
  labourPeriodFor,
  monthRangeFor,
  parseDateOnly,
  todayDateOnly
} from "../src/lib/dates";

describe("IST date handling", () => {
  it("uses IST rather than UTC near midnight", () => {
    // 2026-03-31T19:00Z is 2026-04-01 00:30 IST.
    const instant = new Date("2026-03-31T19:00:00.000Z");
    expect(formatDateOnly(dateOnlyFromInstant(instant))).toBe("2026-04-01");
    expect(formatDateOnly(todayDateOnly(instant))).toBe("2026-04-01");
  });

  it("rejects invalid calendar dates", () => {
    expect(() => parseDateOnly("2026-02-30")).toThrow();
    expect(() => parseDateOnly("01-02-2026")).toThrow();
    expect(formatDateOnly(parseDateOnly("2026-02-28"))).toBe("2026-02-28");
  });
});

describe("financial year and invoice numbering", () => {
  it("starts a new financial year in April", () => {
    expect(financialYearLabel(parseDateOnly("2026-03-31"))).toBe("2025-26");
    expect(financialYearLabel(parseDateOnly("2026-04-01"))).toBe("2026-27");
    expect(financialYearLabel(parseDateOnly("2027-03-31"))).toBe("2026-27");
    expect(formatDateOnly(financialYearStartDate(parseDateOnly("2026-03-31")))).toBe("2025-04-01");
    expect(formatDateOnly(financialYearStartDate(parseDateOnly("2026-04-01")))).toBe("2026-04-01");
  });

  it("formats invoice numbers with a four-digit sequence", () => {
    expect(formatInvoiceNo("KYB", "2026-27", 1)).toBe("KYB/2026-27/0001");
    expect(formatInvoiceNo("KYB", "2026-27", 12345)).toBe("KYB/2026-27/12345");
  });
});

describe("labour periods", () => {
  it("runs 1st-15th and 16th-last day", () => {
    const firstHalf = labourPeriodFor(parseDateOnly("2026-02-05"));
    expect(formatDateOnly(firstHalf.start)).toBe("2026-02-01");
    expect(formatDateOnly(firstHalf.end)).toBe("2026-02-15");
    expect(isLabourPeriodBoundary(firstHalf.start, firstHalf.end)).toBe(true);

    const secondHalf = labourPeriodFor(parseDateOnly("2026-02-20"));
    expect(formatDateOnly(secondHalf.start)).toBe("2026-02-16");
    expect(formatDateOnly(secondHalf.end)).toBe("2026-02-28");
    expect(isLabourPeriodBoundary(secondHalf.start, secondHalf.end)).toBe(true);
  });

  it("handles leap-year February end", () => {
    const period = labourPeriodFor(parseDateOnly("2028-02-16"));
    expect(formatDateOnly(period.end)).toBe("2028-02-29");
  });

  it("rejects a period crossing a boundary", () => {
    expect(isLabourPeriodBoundary(parseDateOnly("2026-02-02"), parseDateOnly("2026-02-15"))).toBe(false);
  });
});

describe("month range", () => {
  it("returns start and next-month start in IST", () => {
    const range = monthRangeFor(new Date("2026-12-15T20:00:00.000Z"));
    expect(formatDateOnly(range.start)).toBe("2026-12-01");
    expect(formatDateOnly(range.endExclusive)).toBe("2027-01-01");
  });
});

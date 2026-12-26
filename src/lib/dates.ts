const IST_TIME_ZONE = "Asia/Kolkata";
const DAY_MS = 24 * 60 * 60 * 1000;

const istDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: IST_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

const istPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: IST_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});

/** Returns the IST calendar date for an instant as YYYY-MM-DD. */
export function istCalendarDate(instant: Date): string {
  const parts = istPartsFormatter.formatToParts(instant);
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${value.year}-${value.month}-${value.day}`;
}

/**
 * Converts an instant to the date-only value stored in Prisma @db.Date.
 * The returned Date is UTC midnight for the IST calendar date.
 */
export function dateOnlyFromInstant(instant: Date): Date {
  return parseDateOnly(istCalendarDate(instant));
}

/** Validates YYYY-MM-DD and returns a UTC-midnight date-only Date. */
export function parseDateOnly(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Date must use YYYY-MM-DD.");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new Error("Date is invalid.");
  const [year, month, day] = value.split("-").map(Number);
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new Error("Date is invalid.");
  }
  return date;
}

/** Formats a date-only Date as YYYY-MM-DD. */
export function formatDateOnly(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

/** Start of today in IST as a date-only value. */
export function todayDateOnly(now: Date = new Date()): Date {
  return dateOnlyFromInstant(now);
}

/**
 * Indian financial year label, April-March, e.g. "2026-27".
 * Takes a date-only value whose UTC parts are the IST calendar date.
 */
export function financialYearLabel(dateOnly: Date): string {
  const year = dateOnly.getUTCFullYear();
  const month = dateOnly.getUTCMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/** 1 April of the financial year containing the date-only value. */
export function financialYearStartDate(dateOnly: Date): Date {
  const year = dateOnly.getUTCFullYear();
  const month = dateOnly.getUTCMonth() + 1;
  return makeDateOnly(month >= 4 ? year : year - 1, 4, 1);
}

export function formatInvoiceNo(prefix: string, financialYear: string, number: number): string {
  if (!Number.isInteger(number) || number < 1) throw new Error("Invoice number must be a positive integer.");
  return `${prefix}/${financialYear}/${String(number).padStart(4, "0")}`;
}

export function lastDayOfMonth(year: number, monthOneBased: number): number {
  return new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate();
}

export interface LabourPeriod {
  start: Date;
  end: Date;
}

/** Labour periods run 1st-15th and 16th-last day of the month, in IST. */
export function labourPeriodFor(dateOnly: Date): LabourPeriod {
  const year = dateOnly.getUTCFullYear();
  const month = dateOnly.getUTCMonth() + 1;
  const day = dateOnly.getUTCDate();
  if (day <= 15) {
    return { start: makeDateOnly(year, month, 1), end: makeDateOnly(year, month, 15) };
  }
  return { start: makeDateOnly(year, month, 16), end: makeDateOnly(year, month, lastDayOfMonth(year, month)) };
}

export function isLabourPeriodBoundary(start: Date, end: Date): boolean {
  const startYear = start.getUTCFullYear();
  const startMonth = start.getUTCMonth();
  const startDay = start.getUTCDate();
  if (startDay === 1) {
    return startMonth === end.getUTCMonth()
      && end.getUTCDate() === 15
      && end.getUTCFullYear() === startYear;
  }
  if (startDay === 16) {
    return startMonth === end.getUTCMonth()
      && end.getUTCDate() === lastDayOfMonth(startYear, startMonth + 1)
      && end.getUTCFullYear() === startYear;
  }
  return false;
}

export interface DateRange {
  start: Date;
  endExclusive: Date;
}

/** IST calendar-month range as [start, next month start). */
export function monthRangeFor(instant: Date): DateRange {
  const dateOnly = dateOnlyFromInstant(instant);
  const year = dateOnly.getUTCFullYear();
  const month = dateOnly.getUTCMonth() + 1;
  const start = makeDateOnly(year, month, 1);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const endExclusive = makeDateOnly(nextYear, nextMonth, 1);
  return { start, endExclusive };
}

export function addDays(dateOnly: Date, days: number): Date {
  return new Date(dateOnly.getTime() + days * DAY_MS);
}

function makeDateOnly(year: number, monthOneBased: number, day: number): Date {
  return new Date(Date.UTC(year, monthOneBased - 1, day));
}

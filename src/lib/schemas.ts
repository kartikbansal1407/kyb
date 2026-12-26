import { z } from "zod";
import Decimal from "decimal.js";
import { parseDateOnly } from "./dates";

export const gstRateSchema = z.enum(["ZERO", "FIVE", "TWELVE", "EIGHTEEN", "TWENTY_EIGHT"]);
export const uuidSchema = z.string().uuid("Invalid identifier.");
export const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date in YYYY-MM-DD format.")
  .refine((value) => {
    try {
      parseDateOnly(value);
      return true;
    } catch {
      return false;
    }
  }, "Enter a valid date.");

export interface DecimalOptions {
  places: number;
  max: string;
  label: string;
  signed?: boolean;
  allowZero?: boolean;
}

/**
 * A strict decimal string with at most `places` decimals, bounded by `max`.
 * - default: must be > 0
 * - allowZero: >= 0 (or any value when signed)
 * - signed: negative values allowed
 */
export function decimalSchema(options: DecimalOptions) {
  const pattern = options.places === 0
    ? /^-?\d+$/
    : new RegExp(`^-?\\d+(\\.\\d{1,${options.places}})?$`);
  const precisionMessage = options.places === 0
    ? `${options.label} must be a whole number.`
    : `${options.label} must be a number with at most ${options.places} decimals.`;
  return z
    .string()
    .trim()
    .regex(pattern, precisionMessage)
    .refine((value) => {
      try {
        const number = new Decimal(value);
        const max = new Decimal(options.max);
        if (number.abs().gt(max)) return false;
        if (options.signed) {
          return options.allowZero ? true : !number.isZero();
        }
        if (options.allowZero) return number.gte(0);
        return number.gt(0);
      } catch {
        return false;
      }
    }, `${options.label} is out of range.`);
}

export const roundOffSchema = z
  .string()
  .trim()
  .regex(/^-?\d+(\.\d{1,2})?$/, "Round off must be a number with at most 2 decimals.")
  .refine((value) => new Decimal(value).abs().lte(1), "Round off must be between -1.00 and 1.00.");

export const saleRoundOffSchema = z
  .string()
  .trim()
  .regex(/^-?\d+(\.\d{1,2})?$/, "Round off must be a number with at most 2 decimals.")
  .refine((value) => new Decimal(value).abs().lte(0.5), "Round off must be between -0.50 and 0.50.");

export function checkbox(value: FormDataEntryValue | null): boolean {
  return value === "on" || value === "true" || value === "1";
}

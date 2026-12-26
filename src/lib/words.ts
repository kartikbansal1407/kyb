import Decimal from "decimal.js";

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen"
];

const TENS = [
  "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"
];

function twoDigits(value: number): string {
  if (value < 20) return ONES[value];
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  return ones === 0 ? TENS[tens] : `${TENS[tens]} ${ONES[ones]}`;
}

function threeDigits(value: number): string {
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rest > 0) parts.push(twoDigits(rest));
  return parts.join(" ");
}

/** Indian numbering system: crore, lakh, thousand, hundred. */
export function integerInIndianWords(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("A non-negative integer is required.");
  if (value === 0) return "Zero";
  const crore = Math.floor(value / 10000000);
  const lakh = Math.floor((value % 10000000) / 100000);
  const thousand = Math.floor((value % 100000) / 1000);
  const rest = value % 1000;
  const parts: string[] = [];
  if (crore > 0) parts.push(`${integerInIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigits(rest));
  return parts.join(" ");
}

/** Invoice total in words, e.g. "Rupees One Thousand Two Hundred Fifty and Fifty Paise Only". */
export function amountInWords(amount: Decimal.Value): string {
  const decimal = new Decimal(amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const negative = decimal.isNegative();
  const absolute = decimal.abs();
  const rupees = absolute.trunc().toNumber();
  const paise = absolute.minus(rupees).times(100).round().toNumber();
  const parts = [`Rupees ${integerInIndianWords(rupees)}`];
  if (paise > 0) parts.push(`and ${twoDigits(paise)} Paise`);
  return `${negative ? "Minus " : ""}${parts.join(" ")} Only`;
}

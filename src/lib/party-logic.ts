export type PartyType = "SUPPLIER" | "CUSTOMER";
export type PaymentDirection = "IN" | "OUT";

/** Lower-case, trimmed, single-spaced name used for the duplicate guard. */
export function normalizePartyName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeGstin(value: string): string | null {
  const trimmed = value.trim().toUpperCase();
  return trimmed ? trimmed : null;
}

/** Customers normally pay IN; suppliers are normally paid OUT. */
export function normalPaymentDirection(type: PartyType): PaymentDirection {
  return type === "CUSTOMER" ? "IN" : "OUT";
}

/** A payment in the opposite direction is allowed only when marked as a refund. */
export function isPaymentDirectionAllowed(
  type: PartyType,
  direction: PaymentDirection,
  isRefund: boolean
): boolean {
  if (direction === normalPaymentDirection(type)) return true;
  return isRefund;
}

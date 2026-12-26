import "server-only";

/** Logs error details server-side, with connection-string secrets redacted. */
export function logServerError(context: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const safe = message
    .replace(/postgres(?:ql)?:\/\/[^\s@]+@/gi, "postgresql://[redacted]@")
    .replace(/[a-f0-9]{64}/gi, "[redacted]");
  console.error(`[kyb] ${context}: ${safe}`);
}

import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { AuditAction } from "@/generated/prisma/enums";

const REDACTED_KEYS = new Set([
  "password",
  "passwordhash",
  "currentpassword",
  "newpassword",
  "cookie",
  "sessionsecret",
  "secret"
]);

export interface AuditInput {
  action: AuditAction;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}

/**
 * Writes an audit entry inside the caller's transaction. Sensitive keys are
 * stripped before storage so passwords and hashes can never be logged.
 */
export async function writeAudit(tx: Prisma.TransactionClient, input: AuditInput): Promise<void> {
  const data: Prisma.AuditLogUncheckedCreateInput = {
    action: input.action,
    entity: input.entity,
    entityId: input.entityId ?? null
  };
  if (input.before !== undefined) {
    const before = sanitize(input.before);
    data.before = before === null ? Prisma.JsonNull : (before as Prisma.InputJsonValue);
  }
  if (input.after !== undefined) {
    const after = sanitize(input.after);
    data.after = after === null ? Prisma.JsonNull : (after as Prisma.InputJsonValue);
  }
  await tx.auditLog.create({ data });
}

function sanitize(value: unknown): unknown {
  if (value === undefined) return null;
  return redact(JSON.parse(JSON.stringify(value)));
}

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) continue;
      result[key] = redact(entry);
    }
    return result;
  }
  return value;
}

import "server-only";
import { z } from "zod";

const envSchema = z.object({
  KYB_PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  SESSION_SECRET: z.string().regex(/^[a-f0-9]{64}$/i, "SESSION_SECRET must be 64 hexadecimal characters"),
  DATABASE_URL: z.string().url().refine((value) => value.startsWith("postgresql://"), "DATABASE_URL must use PostgreSQL"),
  TZ: z.literal("Asia/Kolkata").default("Asia/Kolkata")
}).passthrough();

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const missingOrInvalid = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Invalid KYB environment configuration: ${missingOrInvalid}`);
}

export const env = parsed.data;
export const sessionKey = Buffer.from(env.SESSION_SECRET, "hex");

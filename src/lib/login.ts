import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { createSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { activeLockUntil } from "@/lib/login-lockout";

const loginSchema = z.object({ password: z.string().min(1).max(1024) }).strict();
const dummyHashPromise = hash("not-a-real-user-password");

export type LoginResult = { error?: string };

export async function login(formData: FormData): Promise<LoginResult> {
  const parsed = loginSchema.safeParse({ password: formData.get("password") });
  if (!parsed.success) {
    await recordAttempt(false);
    return { error: "Unable to log in. Check your password and try again." };
  }

  const now = new Date();
  const latestSuccess = await prisma.loginAttempt.findFirst({
    where: { success: true },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true }
  });
  const attempts = await prisma.loginAttempt.findMany({
    where: {
      success: false,
      createdAt: {
        gte: new Date(now.getTime() - 5 * 60_000),
        ...(latestSuccess ? { gt: latestSuccess.createdAt } : {})
      }
    },
    orderBy: { createdAt: "desc" },
    take: 10
  });
  const isLocked = activeLockUntil(attempts.map(({ createdAt }) => createdAt), now) !== null;
  const authState = await prisma.authState.findUnique({ where: { id: 1 } });

  if (!authState) {
    await dummyVerify(parsed.data.password);
    await recordAttempt(false);
    return { error: "Unable to log in. Check your password and try again." };
  }

  const valid = isLocked
    ? await dummyVerify(parsed.data.password)
    : await verify(authState.passwordHash, parsed.data.password);

  if (!valid || isLocked) {
    await recordAttempt(false, !isLocked);
    return { error: "Unable to log in. Check your password and try again." };
  }

  await prisma.$transaction(async (tx) => {
    await tx.loginAttempt.create({ data: { success: true } });
    await tx.auditLog.create({
      data: { action: "LOGIN_SUCCESS", entity: "AuthState", entityId: "1" }
    });
    await tx.loginAttempt.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - 30 * 24 * 60 * 60_000) } }
    });
  });

  const token = await createSession(authState.sessionVersion);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions);
  return {};
}

async function dummyVerify(password: string): Promise<boolean> {
  return verify(await dummyHashPromise, password);
}

async function recordAttempt(success: boolean, addRateLimitAttempt = true): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (addRateLimitAttempt) {
      await tx.loginAttempt.create({ data: { success } });
    }
    await tx.auditLog.create({
      data: { action: "LOGIN_FAILURE", entity: "AuthState", entityId: "1" }
    });
    await tx.loginAttempt.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60_000) } }
    });
  });
}

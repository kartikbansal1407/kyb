import "server-only";
import { cookies } from "next/headers";
import { env, sessionKey } from "@/lib/env";
import { prisma } from "@/lib/db";
import { createSessionToken, readSessionToken } from "@/lib/session-token";

export const SESSION_COOKIE = "kyb_session";
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;

export async function createSession(sessionVersion: number): Promise<string> {
  return createSessionToken(sessionVersion, sessionKey);
}

export async function verifySession(token: string): Promise<{ sessionVersion: number } | null> {
  return readSessionToken(token, sessionKey);
}

export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) throw new Error("Unauthorized");
  const claims = await verifySession(token);
  if (!claims) throw new Error("Unauthorized");

  const authState = await prisma.authState.findUnique({ where: { id: 1 } });
  if (!authState || claims.sessionVersion !== authState.sessionVersion) {
    throw new Error("Unauthorized");
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: false,
  path: "/",
  maxAge: SESSION_LIFETIME_SECONDS
};

export function expectedHosts(): Set<string> {
  return new Set([`localhost:${env.KYB_PORT}`, `127.0.0.1:${env.KYB_PORT}`]);
}

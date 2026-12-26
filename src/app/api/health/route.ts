import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let db = false;
  let migrationsUpToDate = false;
  let lastBackupAt: string | null = null;

  try {
    await prisma.$queryRaw`SELECT 1`;
    db = true;
    const migrations = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint AS count
      FROM "_prisma_migrations"
      WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL
    `;
    migrationsUpToDate = migrations.length > 0;
  } catch {
    db = false;
  }

  try {
    const backupStatus = JSON.parse(await readFile("/kyb/backups/last-backup.json", "utf8")) as {
      lastBackupAt?: unknown;
    };
    if (typeof backupStatus.lastBackupAt === "string") lastBackupAt = backupStatus.lastBackupAt;
  } catch {
    lastBackupAt = null;
  }

  return NextResponse.json(
    { ok: db && migrationsUpToDate, db, migrationsUpToDate, lastBackupAt },
    { status: db && migrationsUpToDate ? 200 : 503 }
  );
}

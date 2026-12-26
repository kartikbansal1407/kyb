import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

function requestsDir(): string {
  return join(process.env.KYB_BACKUPS_DIR ?? "/kyb/backups", "requests");
}

async function enqueue(kind: "backup" | "export"): Promise<void> {
  const dir = requestsDir();
  await mkdir(dir, { recursive: true });
  const name = `${kind}-${Date.now()}-${randomUUID()}`;
  await writeFile(join(dir, name), "", { flag: "wx" });
}

export async function requestBackup(): Promise<void> {
  await enqueue("backup");
}

export async function requestExport(): Promise<void> {
  await enqueue("export");
}

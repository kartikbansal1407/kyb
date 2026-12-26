import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readDiskSpace, isDiskSpaceLow, type DiskSpace } from "@/lib/disk";

const BACKUP_MAX_AGE_MS = 26 * 60 * 60 * 1000;

export interface BackupFileStatus {
  lastBackupAt: string | null;
  verified: boolean;
  secondCopySucceeded: boolean;
}

export interface CopyFileStatus {
  lastCopyAt: string | null;
  secondCopySucceeded: boolean;
}

export interface RestoreFileStatus {
  lastRestoreCheckAt: string | null;
  passed: boolean;
}

export interface DataSafetyStatus {
  lastBackupAt: string | null;
  backupVerified: boolean;
  backupStale: boolean;
  secondCopySucceeded: boolean;
  secondCopyMissing: boolean;
  lastCopyAt: string | null;
  lastRestoreCheckAt: string | null;
  restoreCheckFailed: boolean;
  disk: DiskSpace;
  diskLow: boolean;
  critical: boolean;
}

function backupsDir(): string {
  return process.env.KYB_BACKUPS_DIR ?? "/kyb/backups";
}

async function readJson<T>(name: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(join(backupsDir(), name), "utf8")) as T;
  } catch {
    return null;
  }
}

export async function readBackupFileStatus(): Promise<BackupFileStatus> {
  const raw = await readJson<Partial<BackupFileStatus>>("last-backup.json");
  return {
    lastBackupAt: typeof raw?.lastBackupAt === "string" ? raw.lastBackupAt : null,
    verified: raw?.verified === true,
    secondCopySucceeded: raw?.secondCopySucceeded === true
  };
}

export async function readCopyFileStatus(): Promise<CopyFileStatus> {
  const raw = await readJson<Partial<CopyFileStatus>>("copy-status.json");
  return {
    lastCopyAt: typeof raw?.lastCopyAt === "string" ? raw.lastCopyAt : null,
    secondCopySucceeded: raw?.secondCopySucceeded === true
  };
}

export async function readRestoreFileStatus(): Promise<RestoreFileStatus> {
  const raw = await readJson<Partial<RestoreFileStatus>>("restore-status.json");
  return {
    lastRestoreCheckAt: typeof raw?.lastRestoreCheckAt === "string" ? raw.lastRestoreCheckAt : null,
    passed: raw?.passed === true
  };
}

export async function getDataSafetyStatus(now: Date = new Date()): Promise<DataSafetyStatus> {
  const [backup, copy, restore, disk] = await Promise.all([
    readBackupFileStatus(),
    readCopyFileStatus(),
    readRestoreFileStatus(),
    readDiskSpace()
  ]);

  const backupTime = backup.lastBackupAt ? Date.parse(backup.lastBackupAt) : Number.NaN;
  const backupStale = !backup.lastBackupAt
    || Number.isNaN(backupTime)
    || now.getTime() - backupTime > BACKUP_MAX_AGE_MS;
  const secondCopySucceeded = copy.secondCopySucceeded || backup.secondCopySucceeded;
  const secondCopyMissing = !copy.lastCopyAt;
  const restoreCheckFailed = restore.lastRestoreCheckAt !== null && !restore.passed;
  const diskLow = isDiskSpaceLow(disk);

  const critical = !backup.verified
    || backupStale
    || !secondCopySucceeded
    || secondCopyMissing
    || restoreCheckFailed
    || diskLow;

  return {
    lastBackupAt: backup.lastBackupAt,
    backupVerified: backup.verified,
    backupStale,
    secondCopySucceeded,
    secondCopyMissing,
    lastCopyAt: copy.lastCopyAt,
    lastRestoreCheckAt: restore.lastRestoreCheckAt,
    restoreCheckFailed,
    disk,
    diskLow,
    critical
  };
}

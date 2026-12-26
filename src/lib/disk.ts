import "server-only";
import { statfs } from "node:fs/promises";

const GB = 1024 ** 3;

/** Dashboard turns red below this on either disk. */
export const DASHBOARD_LOW_SPACE_BYTES = 5 * GB;
/** New writes are blocked below this on the database disk. */
export const WRITE_MIN_FREE_BYTES = 1 * GB;

export interface DiskSpace {
  databaseFreeBytes: number | null;
  backupsFreeBytes: number | null;
}

async function freeBytes(path: string): Promise<number | null> {
  try {
    const stats = await statfs(path);
    return Number(stats.bavail) * Number(stats.bsize);
  } catch {
    return null;
  }
}

/**
 * The app container's own filesystem lives on the Docker disk that holds the
 * database volume; /kyb/backups is the host bind mount. Checking both covers
 * the two disks that can fill up.
 */
export async function readDiskSpace(): Promise<DiskSpace> {
  const [databaseFreeBytes, backupsFreeBytes] = await Promise.all([
    freeBytes("/"),
    freeBytes(process.env.KYB_BACKUPS_DIR ?? "/kyb/backups")
  ]);
  return { databaseFreeBytes, backupsFreeBytes };
}

export function isDiskSpaceLow(space: DiskSpace): boolean {
  const checks = [space.databaseFreeBytes, space.backupsFreeBytes].filter((value): value is number => value !== null);
  return checks.length === 0 ? false : checks.some((value) => value < DASHBOARD_LOW_SPACE_BYTES);
}

export function isWriteBlocked(space: DiskSpace): boolean {
  return space.databaseFreeBytes !== null && space.databaseFreeBytes < WRITE_MIN_FREE_BYTES;
}

export function formatGigabytes(bytes: number | null): string {
  if (bytes === null) return "unknown";
  return `${(bytes / GB).toFixed(1)} GB`;
}

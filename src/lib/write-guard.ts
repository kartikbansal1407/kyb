import "server-only";
import { readDiskSpace, isWriteBlocked } from "@/lib/disk";

/**
 * Blocks new writes when the database disk is critically low (under 1 GB).
 * Reading, exporting and backups continue to work.
 */
export async function assertWritesAllowed(): Promise<void> {
  const space = await readDiskSpace();
  if (isWriteBlocked(space)) {
    throw new Error(
      "KYB storage is critically low (under 1 GB free). Free disk space before saving new entries. Reading, exporting and backups still work."
    );
  }
}

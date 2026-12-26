const WINDOW_MS = 5 * 60_000;
const LOCK_MS = 60_000;
const FAILURE_LIMIT = 10;

export function activeLockUntil(failedAtDescending: readonly Date[], now: Date): Date | null {
  const recent = failedAtDescending.filter((date) => now.getTime() - date.getTime() < WINDOW_MS);
  if (recent.length < FAILURE_LIMIT) return null;
  const tenthMostRecent = recent[FAILURE_LIMIT - 1];
  const lockUntil = new Date(tenthMostRecent.getTime() + LOCK_MS);
  return lockUntil > now ? lockUntil : null;
}

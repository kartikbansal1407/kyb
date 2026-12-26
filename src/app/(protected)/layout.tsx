import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getDataSafetyStatus } from "@/lib/backup-status";
import { AppShell } from "@/components/layout/app-shell";

const STATUS_LABELS: Record<string, string> = {
  ok: "Data safe",
  warn: "Backup warning",
  error: "Data unsafe",
};

function safetyStatus(s: Awaited<ReturnType<typeof getDataSafetyStatus>>): "ok" | "warn" | "error" {
  if (!s.lastBackupAt || s.restoreCheckFailed || (!s.secondCopySucceeded && s.secondCopyMissing !== false)) {
    return "error";
  }
  if (s.backupStale || s.diskLow) return "warn";
  return "ok";
}

export const dynamic = "force-dynamic";

export default async function ProtectedLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  await requireSession();
  const [settings, safety] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    getDataSafetyStatus(),
  ]);
  const businessName = settings?.businessName || "KYB";
  const status = safetyStatus(safety);

  return (
    <AppShell
      businessName={businessName}
      status={status}
      statusLabel={STATUS_LABELS[status]}
    >
      {children}
    </AppShell>
  );
}

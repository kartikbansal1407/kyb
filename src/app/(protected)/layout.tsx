import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getDataSafetyStatus } from "@/lib/backup-status";
import { TopBar } from "@/components/layout/topbar";
import { Sidebar } from "@/components/layout/sidebar";
import { Button } from "@/components/ui/button";

const MAIN_MENU = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/products", label: "Products" },
  { href: "/production", label: "Production" },
  { href: "/purchases", label: "Purchases" },
  { href: "/sales", label: "Sales" },
  { href: "/payments", label: "Payments" },
  { href: "/parties", label: "Parties" },
  { href: "/labour", label: "Labour" },
  { href: "/adjustments", label: "Stock adjustment" },
  { href: "/reports", label: "Reports" },
];

const ACCOUNT_MENU = [
  { href: "/costing", label: "Costing" },
  { href: "/raw-materials", label: "Raw materials" },
  { href: "/settings", label: "Settings" },
];

function safetyStatus(s: Awaited<ReturnType<typeof getDataSafetyStatus>>): "ok" | "warn" | "error" {
  if (!s.lastBackupAt || s.restoreCheckFailed || (!s.secondCopySucceeded && s.secondCopyMissing !== false)) {
    return "error";
  }
  if (s.backupStale || s.diskLow) return "warn";
  return "ok";
}

const STATUS_LABELS: Record<string, string> = {
  ok: "Data safe",
  warn: "Backup warning",
  error: "Data unsafe",
};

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
    <>
      <TopBar
        businessName={businessName}
        status={status}
        statusLabel={STATUS_LABELS[status]}
        collapsed={false}
        setCollapsed={() => {}}
        mobileOpen={false}
        setMobileOpen={() => {}}
      />
      <Sidebar items={MAIN_MENU} />
      <main className="pl-64 sm:pl-64 pt-20 pb-24 max-w-[1280px] mx-auto px-6 sm:px-8">
        {children}
      </main>
    </>
  );
}

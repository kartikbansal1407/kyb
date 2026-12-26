import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { getDataSafetyStatus } from "@/lib/backup-status";
import { MobileMenu, DataSafetyLight } from "@/components/layout/top-bar";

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
      <header className="print-hidden fixed top-0 left-0 right-0 z-40 border-b border-slate-200 bg-white px-6 py-3">
        <div className="flex items-center gap-4 max-w-[1280px] mx-auto px-4">
          <div className="flex items-center gap-2 shrink-0">
            <Link className="font-bold tracking-wide text-blue-900" href="/dashboard">
              KYB
            </Link>
            <span className="text-sm font-medium text-slate-700">{businessName}</span>
          </div>
          <nav className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto text-sm text-slate-700" id="main-menu">
            {MAIN_MENU.map((item) => (
              <Link key={item.href} href={item.href} className="whitespace-nowrap rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <DataSafetyLight status={status} />
            <details className="relative shrink-0">
              <summary className="inline-flex items-center gap-2 cursor-pointer list-none rounded border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50" role="button">
                <span className="sr-only">Account</span>
                Account
              </summary>
              <div className="absolute right-0 z-50 mt-2 grid w-48 gap-1 rounded border border-slate-200 bg-white p-1.5 text-sm shadow-lg">
                {ACCOUNT_MENU.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="rounded px-3 py-1.5 hover:bg-slate-50 block"
                    onClick={() => (document.querySelector("details[open]") as HTMLDetailsElement | null)?.removeAttribute("open")}
                  >
                    {item.label}
                  </Link>
                ))}
                <form action={logoutAction} className="border-t border-slate-200 pt-1.5 mt-1">
                  <button type="submit" className="w-full rounded px-3 py-1.5 text-left hover:bg-slate-50 text-sm font-medium">
                    Logout
                  </button>
                </form>
              </div>
            </details>
          </div>
        </div>
      </header>
      <main className="max-w-[1280px] mx-auto px-6 pt-14 pb-24">{children}</main>
    </>
  );
}

import Link from "next/link";
import { requireSession } from "@/lib/session";
import { Card, CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

const REPORTS = [
  { href: "/reports/party-ledger", title: "Party ledger", detail: "Opening balance, bills and payments with running GST and non-GST balances." },
  { href: "/reports/stock-history", title: "Stock history", detail: "Every movement for a raw material or product with a running balance." },
  { href: "/reports/gst-summary", title: "GST summary", detail: "Output and input tax by month and rate, with non-GST bills listed separately." },
  { href: "/reports/wastage", title: "Wastage", detail: "Wastage per material and per batch." },
  { href: "/reports/audit", title: "Audit log", detail: "Every create, update, delete, restore and login event." }
];

export default async function ReportsPage() {
  await requireSession();

  return (
    <main className="page">
      <SectionHead kicker="Insights" title="Reports" desc="Each report has date filters, a table and a Download CSV button." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((report) => (
          <Link key={report.href} href={report.href} className="group block">
            <Card elevated className="h-full transition-colors group-hover:border-primary-border">
              <div className="flex flex-col gap-2">
                <span className="text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                  {report.title}
                </span>
                <p className="text-sm text-muted-foreground">{report.detail}</p>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}

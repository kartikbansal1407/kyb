import Link from "next/link";
import { requireSession } from "@/lib/session";
import { Card, CardHead } from "@/components/ui/card";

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
      <div className="section-head">
        <div>
          <p className="small">REPORTS</p>
          <h1>Reports</h1>
        </div>
      </div>

      <section className="section">
        <CardHead title="All reports" desc="Each report has date filters, a table and a Download CSV button." />
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {REPORTS.map((report) => (
            <Card key={report.href} padded>
              <h2 className="text-base font-semibold">{report.title}</h2>
              <p className="mt-1 small text-slate-600">{report.detail}</p>
              <Link href={report.href} className="mt-3 inline-block text-sm underline hover:text-blue-900">Open report →</Link>
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}

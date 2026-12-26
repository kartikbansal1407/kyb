import Link from "next/link";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { loadWastage } from "@/lib/reports";
import { Badge } from "@/components/ui/badge";
import { CardHead, Card } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

export default async function WastagePage() {
  await requireSession();
  const { summary, batches } = await loadWastage();

  return (
    <main className="page">
      <SectionHead title="Wastage" desc="Wastage per material and per batch.">
        <Link href="/api/reports/wastage" className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary">Export CSV</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="Wastage per material" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Material</th>
                <th>Unit</th>
                <th className="right">Used</th>
                <th className="right">Wastage</th>
                <th className="right">Waste %</th>
              </tr>
            </thead>
            <tbody>
              {summary.length === 0 ? (
                <tr><td colSpan={5} className="text-muted-foreground">No production batches yet.</td></tr>
              ) : summary.map((row) => (
                <tr key={row.materialId} className="border-b border-border">
                  <td>{row.name}</td>
                  <td>{row.unit}</td>
                  <td className="right font-mono">{row.used.toFixed(3)}</td>
                  <td className="right font-mono">{row.wastage.toFixed(3)}</td>
                  <td className="right font-mono">{row.wastePercent.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <CardHead title="Wastage per batch" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th className="right">Date</th>
                <th>Product</th>
                <th>Material</th>
                <th className="right">Used</th>
                <th className="right">Wastage</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 ? (
                <tr><td colSpan={5} className="text-muted-foreground">No production batches yet.</td></tr>
              ) : batches.slice(0, 300).map((row, index) => (
                <tr key={`${row.batchId}-${row.material}-${index}`} className="border-b border-border">
                  <td className="right text-[0.75rem] whitespace-nowrap">{formatDateOnly(row.date)}</td>
                  <td>{row.product}</td>
                  <td>{row.material}</td>
                  <td className="right font-mono">{row.used.toFixed(3)} {row.unit}</td>
                  <td className="right font-mono">{row.wastage.toFixed(3)} {row.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

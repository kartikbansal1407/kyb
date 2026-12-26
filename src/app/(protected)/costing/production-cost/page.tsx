import Link from "next/link";
import Decimal from "decimal.js";
import { loadProductionCostReport } from "@/lib/costing";
import { formatDateOnly, monthRangeFor, parseDateOnly, todayDateOnly } from "@/lib/dates";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CardHead, Card } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

function money(value: Decimal): string {
  return value.toFixed(2);
}

function readDate(value: string | undefined, fallback: Date): Date {
  if (!value) return fallback;
  try {
    return parseDateOnly(value);
  } catch {
    return fallback;
  }
}

export default async function ProductionCostPage({
  searchParams
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const today = todayDateOnly();
  const monthStart = monthRangeFor(new Date()).start;
  const from = readDate(params.from, monthStart);
  const to = readDate(params.to, today);
  const [start, end] = from.getTime() <= to.getTime() ? [from, to] : [to, from];
  const report = await loadProductionCostReport({ from: start, to: end });
  const csvHref = `/api/costing/production?from=${formatDateOnly(start)}&to=${formatDateOnly(end)}`;

  return (
    <main className="page">
      <SectionHead title="Production cost" desc="Per batch and per product by month, using saved cost snapshots.">
        <Link href={csvHref} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary">Export CSV</Link>
      </SectionHead>

      <form method="get" action="/costing/production-cost" className="flex flex-wrap items-end gap-3 mb-4">
        <Input label="From" name="from" type="date" defaultValue={formatDateOnly(start)} />
        <Input label="To" name="to" type="date" defaultValue={formatDateOnly(end)} />
        <Button variant="primary" type="submit" size="sm">Show</Button>
      </form>

      <section className="section">
        <CardHead title="Product by month" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Month</th>
                <th>Product</th>
                <th className="right">Pieces made</th>
                <th className="right">Total cost</th>
                <th className="right">Avg cost / piece</th>
                <th className="right">Selling price</th>
                <th className="right">Margin / piece</th>
                <th>Flag</th>
              </tr>
            </thead>
            <tbody>
              {report.monthlyRows.length === 0 ? (
                <tr><td colSpan={8} className="text-muted-foreground">No production in this range.</td></tr>
              ) : report.monthlyRows.map((row) => (
                <tr key={`${row.month}:${row.productId}`} className="border-b border-border">
                  <td>{row.month}</td>
                  <td>{row.productName} — {row.color}</td>
                  <td className="right font-mono">{row.pieces.toString()}</td>
                  <td className="right font-mono">{money(row.totalCost)}</td>
                  <td className="right font-mono">{money(row.averageCost)}</td>
                  <td className="right font-mono">{money(row.sellingPrice)}</td>
                  <td className={`right font-mono ${row.margin.isNegative() ? "text-danger" : ""}`}>{money(row.margin)}</td>
                  <td>
                    <Badge variant={row.incomplete ? "warning" : "success"} className="text-[0.75rem]">
                      {row.incomplete ? "Incomplete cost" : "Complete"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <CardHead title="Batches" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th className="right">Date</th>
                <th>Product</th>
                <th>Worker</th>
                <th className="right">Pieces</th>
                <th className="right">Cost / piece</th>
                <th className="right">Margin / piece</th>
                <th>Flag</th>
              </tr>
            </thead>
            <tbody>
              {report.batchRows.length === 0 ? (
                <tr><td colSpan={7} className="text-muted-foreground">No batches in this range.</td></tr>
              ) : report.batchRows.map(({ batch, margin }) => (
                <tr key={batch.id} className="border-b border-border">
                  <td className="right text-[0.75rem]">{formatDateOnly(batch.date)}</td>
                  <td>{batch.product.name} — {batch.product.color}</td>
                  <td>{batch.worker.name}</td>
                  <td className="right font-mono">{batch.qtyMade.toString()}</td>
                  <td className="right font-mono">{money(batch.costPerPiece)}</td>
                  <td className={`right font-mono ${margin.isNegative() ? "text-danger" : ""}`}>{money(margin)}</td>
                  <td>
                    <Badge variant={batch.hasMissingRate ? "warning" : "success"} className="text-[0.75rem]">
                      {batch.hasMissingRate ? "Incomplete" : "Complete"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

import Link from "next/link";
import Decimal from "decimal.js";
import { loadProductionCostReport } from "@/lib/costing";
import { formatDateOnly, monthRangeFor, parseDateOnly, todayDateOnly } from "@/lib/dates";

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
    <main className="mx-auto max-w-6xl p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-widest text-slate-500">COSTING</p>
          <h1 className="mt-1 text-2xl font-bold">Production cost</h1>
          <p className="mt-1 text-sm text-slate-600">Per batch and per product by month, using saved cost snapshots.</p>
        </div>
        <Link href={csvHref} className="rounded border border-slate-300 px-3 py-2 text-sm">Export CSV</Link>
      </div>

      <form method="get" action="/costing/production-cost" className="mt-5 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium">
          From
          <input type="date" name="from" defaultValue={formatDateOnly(start)} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          To
          <input type="date" name="to" defaultValue={formatDateOnly(end)} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Show</button>
      </form>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Product by month</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Month</th>
                <th className="py-2 pr-4">Product</th>
                <th className="py-2 pr-4 text-right">Pieces made</th>
                <th className="py-2 pr-4 text-right">Total cost</th>
                <th className="py-2 pr-4 text-right">Average cost / piece</th>
                <th className="py-2 pr-4 text-right">Selling price</th>
                <th className="py-2 pr-4 text-right">Margin / piece</th>
                <th className="py-2">Flag</th>
              </tr>
            </thead>
            <tbody>
              {report.monthlyRows.length === 0 ? (
                <tr><td colSpan={8} className="py-4 text-slate-500">No production in this range.</td></tr>
              ) : report.monthlyRows.map((row) => (
                <tr key={`${row.month}:${row.productId}`} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{row.month}</td>
                  <td className="py-2 pr-4">{row.productName} — {row.color}</td>
                  <td className="py-2 pr-4 text-right font-mono">{row.pieces.toString()}</td>
                  <td className="py-2 pr-4 text-right font-mono">{money(row.totalCost)}</td>
                  <td className="py-2 pr-4 text-right font-mono">{money(row.averageCost)}</td>
                  <td className="py-2 pr-4 text-right font-mono">{money(row.sellingPrice)}</td>
                  <td className={`py-2 pr-4 text-right font-mono ${row.margin.isNegative() ? "text-red-700" : ""}`}>{money(row.margin)}</td>
                  <td className="py-2 text-xs">
                    {row.incomplete ? <span className="text-amber-700">Incomplete cost</span> : <span className="text-green-700">Complete</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Batches</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Product</th>
                <th className="py-2 pr-4">Worker</th>
                <th className="py-2 pr-4 text-right">Pieces</th>
                <th className="py-2 pr-4 text-right">Cost / piece</th>
                <th className="py-2 pr-4 text-right">Margin / piece</th>
                <th className="py-2">Flag</th>
              </tr>
            </thead>
            <tbody>
              {report.batchRows.length === 0 ? (
                <tr><td colSpan={7} className="py-4 text-slate-500">No batches in this range.</td></tr>
              ) : report.batchRows.map(({ batch, margin }) => (
                <tr key={batch.id} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{formatDateOnly(batch.date)}</td>
                  <td className="py-2 pr-4">{batch.product.name} — {batch.product.color}</td>
                  <td className="py-2 pr-4">{batch.worker.name}</td>
                  <td className="py-2 pr-4 text-right font-mono">{batch.qtyMade.toString()}</td>
                  <td className="py-2 pr-4 text-right font-mono">{money(batch.costPerPiece)}</td>
                  <td className={`py-2 pr-4 text-right font-mono ${margin.isNegative() ? "text-red-700" : ""}`}>{money(margin)}</td>
                  <td className="py-2 text-xs">
                    {batch.hasMissingRate ? <span className="text-amber-700">Incomplete</span> : <span className="text-green-700">Complete</span>}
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

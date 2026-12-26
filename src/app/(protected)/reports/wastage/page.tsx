import Link from "next/link";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { loadWastage } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default async function WastagePage() {
  await requireSession();
  const { summary, batches } = await loadWastage();

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold tracking-widest text-slate-500">REPORTS</p>
          <h1 className="mt-1 text-2xl font-bold">Wastage</h1>
        </div>
        <Link href="/api/reports/wastage" className="rounded border border-slate-300 px-4 py-2 text-sm">Export CSV</Link>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Wastage per material</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Material</th>
                <th className="py-2 pr-4">Unit</th>
                <th className="py-2 pr-4 text-right">Used</th>
                <th className="py-2 pr-4 text-right">Wastage</th>
                <th className="py-2 text-right">Waste %</th>
              </tr>
            </thead>
            <tbody>
              {summary.length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-slate-500">No production batches yet.</td></tr>
              ) : summary.map((row) => (
                <tr key={row.materialId} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{row.name}</td>
                  <td className="py-2 pr-4">{row.unit}</td>
                  <td className="py-2 pr-4 text-right font-mono">{row.used.toFixed(3)}</td>
                  <td className="py-2 pr-4 text-right font-mono">{row.wastage.toFixed(3)}</td>
                  <td className="py-2 text-right font-mono">{row.wastePercent.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Wastage per batch</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Product</th>
                <th className="py-2 pr-4">Material</th>
                <th className="py-2 pr-4 text-right">Used</th>
                <th className="py-2 text-right">Wastage</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-slate-500">No production batches yet.</td></tr>
              ) : batches.slice(0, 300).map((row, index) => (
                <tr key={`${row.batchId}-${row.material}-${index}`} className="border-b border-slate-100">
                  <td className="py-2 pr-4 whitespace-nowrap">{formatDateOnly(row.date)}</td>
                  <td className="py-2 pr-4">{row.product}</td>
                  <td className="py-2 pr-4">{row.material}</td>
                  <td className="py-2 pr-4 text-right font-mono">{row.used.toFixed(3)} {row.unit}</td>
                  <td className="py-2 text-right font-mono">{row.wastage.toFixed(3)} {row.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

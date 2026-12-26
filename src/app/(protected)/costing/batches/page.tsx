import Decimal from "decimal.js";
import { loadCostingBatches } from "@/lib/costing";
import { formatDateOnly } from "@/lib/dates";

export const dynamic = "force-dynamic";

function money(value: Decimal): string {
  return value.toFixed(2);
}

export default async function CostingBatchesPage() {
  const rows = await loadCostingBatches();

  return (
    <main className="mx-auto max-w-6xl p-6">
      <p className="text-xs font-semibold tracking-widest text-slate-500">COSTING</p>
      <h1 className="mt-1 text-2xl font-bold">Batch costs</h1>
      <p className="mt-1 text-sm text-slate-600">Saved snapshots. Changing a recipe or piece rate does not change old batches.</p>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Product</th>
                <th className="py-2 pr-3">Worker</th>
                <th className="py-2 pr-3 text-right">Pieces</th>
                <th className="py-2 pr-3 text-right">Material</th>
                <th className="py-2 pr-3 text-right">Labour</th>
                <th className="py-2 pr-3 text-right">Misc</th>
                <th className="py-2 pr-3 text-right">Total</th>
                <th className="py-2 pr-3 text-right">Cost / piece</th>
                <th className="py-2 pr-3 text-right">Margin / piece</th>
                <th className="py-2">Flag</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={11} className="py-4 text-slate-500">No batches yet.</td></tr>
              ) : rows.map(({ batch, margin }) => (
                <tr key={batch.id} className="border-b border-slate-100">
                  <td className="py-2 pr-3">{formatDateOnly(batch.date)}</td>
                  <td className="py-2 pr-3">
                    {batch.product.name} — {batch.product.color}
                    <div className="text-xs text-slate-500">{batch.materials.length} materials · {batch.miscCosts.length} misc</div>
                  </td>
                  <td className="py-2 pr-3">{batch.worker.name}</td>
                  <td className="py-2 pr-3 text-right font-mono">{batch.qtyMade.toString()}</td>
                  <td className="py-2 pr-3 text-right font-mono">{money(batch.materialCost)}</td>
                  <td className="py-2 pr-3 text-right font-mono">{money(batch.labourCost)}</td>
                  <td className="py-2 pr-3 text-right font-mono">{money(batch.miscCost)}</td>
                  <td className="py-2 pr-3 text-right font-mono">{money(batch.totalCost)}</td>
                  <td className="py-2 pr-3 text-right font-mono font-semibold">{money(batch.costPerPiece)}</td>
                  <td className={`py-2 pr-3 text-right font-mono ${margin.isNegative() ? "text-red-700" : ""}`}>{money(margin)}</td>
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

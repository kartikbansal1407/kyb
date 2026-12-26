import Link from "next/link";
import Decimal from "decimal.js";
import { notFound } from "next/navigation";
import { loadProductCosting } from "@/lib/costing";
import { formatDateOnly } from "@/lib/dates";
import { MiscCostManager } from "../../misc-cost-manager";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function money(value: Decimal): string {
  return value.toFixed(2);
}

export default async function ProductCostingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const data = await loadProductCosting(id);
  if (!data) notFound();
  const { product, live, batches } = data;
  const sellingPrice = new Decimal(product.sellingPrice.toString());

  return (
    <main className="mx-auto max-w-6xl p-6">
      <Link href="/costing" className="text-sm text-slate-600 underline">Back to costing</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{product.name} — {product.color}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live cost uses the current recipe, active misc costs and weighted-average material rates.
          </p>
        </div>
        <Link href={`/costing/products/${product.id}/edit`} className="rounded border border-slate-300 px-3 py-2 text-sm">
          Edit costing
        </Link>
      </div>

      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-600">Cost per piece</p>
          <p className="mt-1 text-2xl font-bold">₹{money(live.costPerPiece)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-600">Selling price</p>
          <p className="mt-1 text-2xl font-bold">₹{money(sellingPrice)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-600">Margin per piece</p>
          <p className={`mt-1 text-2xl font-bold ${live.margin.isNegative() ? "text-red-700" : ""}`}>
            ₹{money(live.margin)}
          </p>
          <p className="text-xs text-slate-500">{live.marginPercent.toFixed(2)}% of selling price</p>
        </div>
      </section>

      {live.missingRateMaterials.length > 0 && (
        <p className="mt-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          No rate yet for: {live.missingRateMaterials.join(", ")}. Add a purchase or an opening rate so the cost is complete.
        </p>
      )}

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Recipe cost</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Raw material</th>
                <th className="py-2 pr-4 text-right">Per piece</th>
                <th className="py-2 pr-4 text-right">Wastage %</th>
                <th className="py-2 pr-4 text-right">Average rate</th>
                <th className="py-2 pr-4 text-right">Cost / piece</th>
              </tr>
            </thead>
            <tbody>
              {live.lines.length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-slate-500">No recipe yet.</td></tr>
              ) : live.lines.map((line) => (
                <tr key={line.materialId} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{line.name} <span className="text-xs text-slate-500">({line.unit})</span></td>
                  <td className="py-2 pr-4 text-right font-mono">{new Decimal(line.qtyPerPiece).toString()}</td>
                  <td className="py-2 pr-4 text-right font-mono">{new Decimal(line.wastagePercent).toString()}</td>
                  <td className="py-2 pr-4 text-right font-mono">
                    {line.rate ? line.rate.toFixed(2) : <span className="text-amber-700">no rate</span>}
                  </td>
                  <td className="py-2 pr-4 text-right font-mono">
                    {line.cost ? money(line.cost) : <span className="text-amber-700">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-300 font-semibold">
                <td className="py-2 pr-4" colSpan={4}>Raw material cost</td>
                <td className="py-2 pr-4 text-right font-mono">{money(live.rawMaterial)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <dl className="mt-4 grid gap-1 text-sm sm:max-w-sm">
          <div className="flex justify-between"><dt>Raw material</dt><dd className="font-mono">₹{money(live.rawMaterial)}</dd></div>
          <div className="flex justify-between"><dt>Labour</dt><dd className="font-mono">₹{money(live.labour)}</dd></div>
          <div className="flex justify-between"><dt>Miscellaneous</dt><dd className="font-mono">₹{money(live.miscellaneous)}</dd></div>
          <div className="flex justify-between border-t border-slate-300 pt-1 font-semibold"><dt>Cost per piece</dt><dd className="font-mono">₹{money(live.costPerPiece)}</dd></div>
        </dl>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Misc costs per piece</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600">Only active misc costs are included in new production batches.</p>
        <MiscCostManager
          productId={product.id}
          rows={product.miscCosts.map((line) => ({
            id: line.id,
            name: line.name,
            amountPerPiece: line.amountPerPiece.toFixed(2),
            isActive: line.isActive
          }))}
        />
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Recent batch costs</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Worker</th>
                <th className="py-2 pr-4 text-right">Pieces</th>
                <th className="py-2 pr-4 text-right">Cost / piece</th>
                <th className="py-2 pr-4">Flag</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-slate-500">No batches yet.</td></tr>
              ) : batches.map((batch) => (
                <tr key={batch.id} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{formatDateOnly(batch.date)}</td>
                  <td className="py-2 pr-4">{batch.worker.name}</td>
                  <td className="py-2 pr-4 text-right font-mono">{batch.qtyMade.toString()}</td>
                  <td className="py-2 pr-4 text-right font-mono">{batch.costPerPiece.toFixed(2)}</td>
                  <td className="py-2 text-xs">
                    {batch.hasMissingRate ? <span className="text-amber-700">Incomplete snapshot</span> : <span className="text-green-700">Complete</span>}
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

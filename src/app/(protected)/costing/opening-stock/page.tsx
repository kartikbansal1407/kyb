import Decimal from "decimal.js";
import { loadOpeningStockCosting } from "@/lib/costing";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { OpeningStockForm } from "../opening-stock-form";

export const dynamic = "force-dynamic";

export default async function OpeningStockCostingPage() {
  const { products, openings } = await loadOpeningStockCosting();

  return (
    <main className="mx-auto max-w-5xl p-6">
      <p className="text-xs font-semibold tracking-widest text-slate-500">COSTING</p>
      <h1 className="mt-1 text-2xl font-bold">Opening stock cost</h1>
      <p className="mt-1 text-sm text-slate-600">
        Product opening stock is entered here with its cost per piece. Normal adjustments cannot set product opening cost.
      </p>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Add product opening stock</h2>
        <div className="mt-3">
          <OpeningStockForm products={products} today={formatDateOnly(todayDateOnly())} />
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Product opening entries</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Product</th>
                <th className="py-2 pr-4 text-right">Pieces</th>
                <th className="py-2 pr-4 text-right">Cost / piece</th>
                <th className="py-2 pr-4 text-right">Value</th>
                <th className="py-2 pr-4">Note</th>
              </tr>
            </thead>
            <tbody>
              {openings.length === 0 ? (
                <tr><td colSpan={6} className="py-4 text-slate-500">No product opening entries.</td></tr>
              ) : openings.map((opening) => {
                const rate = opening.unitRate === null ? null : new Decimal(opening.unitRate.toString());
                const value = rate ? new Decimal(opening.change.toString()).times(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : null;
                return (
                  <tr key={opening.id} className="border-b border-slate-100">
                    <td className="py-2 pr-4">{formatDateOnly(opening.date)}</td>
                    <td className="py-2 pr-4">{opening.product?.name ?? "Unknown"} — {opening.product?.color ?? ""}</td>
                    <td className="py-2 pr-4 text-right font-mono">{opening.change.toString()}</td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {rate ? rate.toFixed(2) : <span className="text-amber-700">missing</span>}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono">
                      {value ? value.toFixed(2) : <span className="text-amber-700">estimated</span>}
                    </td>
                    <td className="py-2 pr-4">{opening.note ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

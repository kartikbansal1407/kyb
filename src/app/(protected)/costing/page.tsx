import Link from "next/link";
import Decimal from "decimal.js";
import { loadCostingOverview } from "@/lib/costing";
import { CardHead } from "@/components/ui/card";

export const dynamic = "force-dynamic";

function money(value: Decimal): string {
  return value.toFixed(2);
}

export default async function CostingPage() {
  const rows = await loadCostingOverview();

  return (
    <main className="page">
      <div className="section-head">
        <div>
          <p className="small">COSTING</p>
          <h1>Product cost</h1>
          <p className="mt-1 small text-slate-600">Private costing area. Costs and margins stay here.</p>
        </div>
      </div>

      <section className="section">
        <CardHead title="Active products" desc={rows.length === 0 ? "No active products yet." : undefined} />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Product</th>
                <th className="right">Raw material</th>
                <th className="right">Labour</th>
                <th className="right">Misc</th>
                <th className="right">Cost / piece</th>
                <th className="right">Selling</th>
                <th className="right">Margin</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={9} className="text-slate-600">No active products.</td></tr>
              ) : rows.map(({ product, live }) => {
                const costed = product.recipe.length > 0;
                return (
                  <tr key={product.id} className="border-b border-slate-100">
                    <td>
                      <Link href={`/costing/products/${product.id}`} className="hover:underline font-medium">
                        {product.name} — {product.color}
                      </Link>
                      <div className="small">{product.recipe.length} material lines · {product.miscCosts.length} misc</div>
                    </td>
                    <td className="right font-mono">{costed ? money(live.rawMaterial) : "—"}</td>
                    <td className="right font-mono">{costed ? money(live.labour) : "—"}</td>
                    <td className="right font-mono">{costed ? money(live.miscellaneous) : "—"}</td>
                    <td className="right font-mono font-semibold">{costed ? money(live.costPerPiece) : "—"}</td>
                    <td className="right font-mono">{money(new Decimal(product.sellingPrice.toString()))}</td>
                    <td className={`right font-mono ${costed && live.margin.isNegative() ? "red" : ""}`}>
                      {costed ? <>{money(live.margin)} <span className="text-xs">({live.marginPercent.toFixed(2)}%)</span></> : "—"}
                    </td>
                    <td className="text-xs">
                      {!costed ? (
                        <span className="font-medium text-amber-700">Not costed yet</span>
                      ) : live.missingRateMaterials.length > 0 ? (
                        <span className="text-amber-700">No rate: {live.missingRateMaterials.join(", ")}</span>
                      ) : (
                        <span className="text-green-700">Rates ready</span>
                      )}
                    </td>
                    <td>
                      <Link href={`/costing/products/${product.id}/edit`} className="text-xs border border-slate-300 rounded px-3 py-1 hover:bg-slate-50">
                        Add / edit costing
                      </Link>
                    </td>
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

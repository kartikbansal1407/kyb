import Link from "next/link";
import Decimal from "decimal.js";
import { loadCostingOverview } from "@/lib/costing";
import { CardHead } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

function money(value: Decimal): string {
  return value.toFixed(2);
}

export default async function CostingPage() {
  const rows = await loadCostingOverview();

  return (
    <main className="page">
      <SectionHead title="Product cost" desc="Private costing area. Costs and margins stay here." />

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
                <tr><td colSpan={9} className="text-muted-foreground">No active products.</td></tr>
              ) : rows.map(({ product, live }) => {
                const costed = product.recipe.length > 0;
                return (
                  <tr key={product.id} className="border-b border-border">
                    <td>
                      <Link href={`/costing/products/${product.id}`} className="hover:underline font-medium">
                        {product.name} — {product.color}
                      </Link>
                      <div className="text-[0.75rem] text-muted-foreground">{product.recipe.length} material lines · {product.miscCosts.length} misc</div>
                    </td>
                    <td className="right font-mono">{costed ? money(live.rawMaterial) : "—"}</td>
                    <td className="right font-mono">{costed ? money(live.labour) : "—"}</td>
                    <td className="right font-mono">{costed ? money(live.miscellaneous) : "—"}</td>
                    <td className="right font-mono font-semibold">{costed ? money(live.costPerPiece) : "—"}</td>
                    <td className="right font-mono">{money(new Decimal(product.sellingPrice.toString()))}</td>
                    <td className={`right font-mono ${costed && live.margin.isNegative() ? "text-danger" : ""}`}>
                      {costed ? <>{money(live.margin)} <span className="text-[0.75rem]">({live.marginPercent.toFixed(2)}%)</span></> : "—"}
                    </td>
                    <td className="text-xs">
                      {!costed ? (
                        <span className="font-medium text-warning">Not costed yet</span>
                      ) : live.missingRateMaterials.length > 0 ? (
                        <span className="text-warning">No rate: {live.missingRateMaterials.join(", ")}</span>
                      ) : (
                        <span className="text-success">Rates ready</span>
                      )}
                    </td>
                    <td>
                      <Link href={`/costing/products/${product.id}/edit`} className="text-xs border border-border rounded px-3 py-1 hover:bg-secondary">Add / edit costing</Link>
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

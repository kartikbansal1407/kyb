import Link from "next/link";
import Decimal from "decimal.js";
import { notFound } from "next/navigation";
import { loadProductCosting } from "@/lib/costing";
import { formatDateOnly } from "@/lib/dates";
import { MiscCostManager } from "../../misc-cost-manager";
import { Card, CardHead, StatCard } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";
import { Badge } from "@/components/ui/badge";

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
    <main className="page">
      <SectionHead title={product.name} desc={`${product.color} · Live cost uses the current recipe, active misc costs and weighted-average material rates.`}>
        <Link href="/costing" className="text-sm text-muted-foreground underline hover:text-primary">Back to costing</Link>
        <Link href={`/costing/products/${product.id}/edit`} className="rounded-lg border border-primary bg-primary text-white px-4 py-2 text-sm font-medium">Edit costing</Link>
      </SectionHead>

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Cost per piece" value={`₹${money(live.costPerPiece)}`} />
        <StatCard label="Selling price" value={`₹${money(sellingPrice)}`} />
        <StatCard label="Margin per piece" value={`₹${money(live.margin)}`}>
          <span className={`text-xs font-semibold ${live.margin.isNegative() ? "text-danger" : "text-success"}`}>
            {live.marginPercent.toFixed(2)}% of selling price
          </span>
        </StatCard>
      </section>

      {live.missingRateMaterials.length > 0 && (
        <div className="mt-4 rounded-lg border border-warning/20 bg-warning/5 p-3">
          <p className="text-sm text-warning">No rate yet for: {live.missingRateMaterials.join(", ")}. Add a purchase or an opening rate so the cost is complete.</p>
        </div>
      )}

      <section className="section">
        <CardHead title="Recipe cost" />
        <div className="mt-3 overflow-x-auto">
          <table className="data">
            <thead>
              <tr>
                <th>Raw material</th>
                <th className="right">Per piece</th>
                <th className="right">Wastage %</th>
                <th className="right">Average rate</th>
                <th className="right">Cost / piece</th>
              </tr>
            </thead>
            <tbody>
              {live.lines.length === 0 ? (
                <tr><td colSpan={5} className="text-muted-foreground">No recipe yet.</td></tr>
              ) : live.lines.map((line) => (
                <tr key={line.materialId} className="border-b border-border">
                  <td>{line.name} <span className="text-[0.75rem] text-muted-foreground">({line.unit})</span></td>
                  <td className="right font-mono">{new Decimal(line.qtyPerPiece).toString()}</td>
                  <td className="right font-mono">{new Decimal(line.wastagePercent).toString()}</td>
                  <td className="right font-mono">{line.rate ? line.rate.toFixed(2) : <span className="text-warning">no rate</span>}</td>
                  <td className="right font-mono">{line.cost ? money(line.cost) : <span className="text-warning">—</span>}</td>
                </tr>
              ))}
              <tr className="border-t border-border font-semibold">
                <td className="right" colSpan={4}>Raw material cost</td>
                <td className="right font-mono">{money(live.rawMaterial)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <dl className="mt-4 grid gap-2 text-sm sm:max-w-sm">
          <div className="flex justify-between border-b border-border pb-1">
            <dt className="text-xs text-muted-foreground">Raw material</dt>
            <dd className="font-mono">₹{money(live.rawMaterial)}</dd>
          </div>
          <div className="flex justify-between border-b border-border pb-1">
            <dt className="text-xs text-muted-foreground">Labour</dt>
            <dd className="font-mono">₹{money(live.labour)}</dd>
          </div>
          <div className="flex justify-between border-b border-border pb-1">
            <dt className="text-xs text-muted-foreground">Miscellaneous</dt>
            <dd className="font-mono">₹{money(live.miscellaneous)}</dd>
          </div>
          <div className="flex justify-between pt-1 font-semibold">
            <dt className="text-xs text-muted-foreground">Cost per piece</dt>
            <dd className="font-mono">₹{money(live.costPerPiece)}</dd>
          </div>
        </dl>
      </section>

      <section className="section">
        <CardHead title="Misc costs per piece" desc="Only active misc costs are included in new production batches." />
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

      <section className="section">
        <CardHead title="Recent batch costs" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th className="right">Date</th>
                <th>Worker</th>
                <th className="right">Pieces</th>
                <th className="right">Cost / piece</th>
                <th>Flag</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 ? (
                <tr><td colSpan={5} className="text-muted-foreground">No batches yet.</td></tr>
              ) : batches.map((batch) => (
                <tr key={batch.id} className="border-b border-border">
                  <td className="right text-[0.75rem]">{formatDateOnly(batch.date)}</td>
                  <td>{batch.worker.name}</td>
                  <td className="right font-mono">{batch.qtyMade.toString()}</td>
                  <td className="right font-mono">{batch.costPerPiece.toFixed(2)}</td>
                  <td>
                    <Badge variant={batch.hasMissingRate ? "warning" : "success"} className="text-[0.75rem]">
                      {batch.hasMissingRate ? "Incomplete snapshot" : "Complete"}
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

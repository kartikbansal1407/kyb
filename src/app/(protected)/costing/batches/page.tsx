import Decimal from "decimal.js";
import { loadCostingBatches } from "@/lib/costing";
import { formatDateOnly } from "@/lib/dates";
import { CardHead, Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

function money(value: Decimal): string {
  return value.toFixed(2);
}

export default async function CostingBatchesPage() {
  const rows = await loadCostingBatches();

  return (
    <main className="page">
      <SectionHead title="Batch costs" desc="Saved snapshots. Changing a recipe or piece rate does not change old batches." />

      <Card>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th className="right">Date</th>
                <th>Product</th>
                <th>Worker</th>
                <th className="right">Pieces</th>
                <th className="right">Material</th>
                <th className="right">Labour</th>
                <th className="right">Misc</th>
                <th className="right">Total</th>
                <th className="right">Cost / piece</th>
                <th className="right">Margin / piece</th>
                <th>Flag</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={11} className="text-muted-foreground">No batches yet.</td></tr>
              ) : rows.map(({ batch, margin }) => (
                <tr key={batch.id} className="border-b border-border">
                  <td className="right text-[0.75rem]">{formatDateOnly(batch.date)}</td>
                  <td>
                    {batch.product.name} — {batch.product.color}
                    <div className="text-[0.75rem] text-muted-foreground">{batch.materials.length} materials · {batch.miscCosts.length} misc</div>
                  </td>
                  <td>{batch.worker.name}</td>
                  <td className="right font-mono">{batch.qtyMade.toString()}</td>
                  <td className="right font-mono">{money(batch.materialCost)}</td>
                  <td className="right font-mono">{money(batch.labourCost)}</td>
                  <td className="right font-mono">{money(batch.miscCost)}</td>
                  <td className="right font-mono">{money(batch.totalCost)}</td>
                  <td className="right font-mono font-semibold">{money(batch.costPerPiece)}</td>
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
      </Card>
    </main>
  );
}

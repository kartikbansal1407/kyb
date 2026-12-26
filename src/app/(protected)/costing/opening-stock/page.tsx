import Decimal from "decimal.js";
import { loadOpeningStockCosting } from "@/lib/costing";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { OpeningStockForm } from "../opening-stock-form";
import { CardHead, Card } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

export default async function OpeningStockCostingPage() {
  const { products, openings } = await loadOpeningStockCosting();

  return (
    <main className="page">
      <SectionHead title="Opening stock cost" desc="Product opening stock is entered here with its cost per piece. Normal adjustments cannot set product opening cost." />

      <section className="section">
        <CardHead title="Add product opening stock" />
        <div className="mt-3">
          <OpeningStockForm products={products} today={formatDateOnly(todayDateOnly())} />
        </div>
      </section>

      <section className="section">
        <CardHead title="Product opening entries" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th className="right">Date</th>
                <th>Product</th>
                <th className="right">Pieces</th>
                <th className="right">Cost / piece</th>
                <th className="right">Value</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {openings.length === 0 ? (
                <tr><td colSpan={6} className="text-muted-foreground">No product opening entries.</td></tr>
              ) : openings.map((opening) => {
                const rate = opening.unitRate === null ? null : new Decimal(opening.unitRate.toString());
                const value = rate ? new Decimal(opening.change.toString()).times(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : null;
                return (
                  <tr key={opening.id} className="border-b border-border">
                    <td className="right text-[0.75rem]">{formatDateOnly(opening.date)}</td>
                    <td>{opening.product?.name ?? "Unknown"} — {opening.product?.color ?? ""}</td>
                    <td className="right font-mono">{opening.change.toString()}</td>
                    <td className="right font-mono">{rate ? rate.toFixed(2) : <span className="text-warning">missing</span>}</td>
                    <td className="right font-mono">{value ? value.toFixed(2) : <span className="text-warning">estimated</span>}</td>
                    <td>{opening.note ?? ""}</td>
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

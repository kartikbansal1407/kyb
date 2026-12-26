import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { loadStockHistory } from "@/lib/reports";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CardHead, Card } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

export default async function StockHistoryPage({
  searchParams
}: {
  searchParams: Promise<{ target?: string; id?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const target = params.target === "product" ? "product" : "material";

  const [materials, products] = await Promise.all([
    prisma.rawMaterial.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, isActive: true }
    }),
    prisma.product.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, color: true, isActive: true }
    })
  ]);

  const options = target === "material" ? materials : products;
  const selectedId = params.id && options.some((option) => option.id === params.id)
    ? params.id
    : options[0]?.id;
  const history = selectedId ? await loadStockHistory(target, selectedId) : null;
  const current = history && history.rows.length > 0 ? history.rows[history.rows.length - 1]!.balance : null;

  return (
    <main className="page">
      <SectionHead title="Stock history" desc="Every movement is append-only. Edits and deletes add REVERSAL rows instead of changing history." />

      <section className="section">
        <CardHead title="Select item" />
        <div className="grid gap-4 sm:grid-cols-2">
          <form method="get" action="/reports/stock-history" className="grid gap-2">
            <input type="hidden" name="target" value="material" />
            <Select label="Raw material" name="id" defaultValue={target === "material" ? selectedId : undefined}>
              {materials.length === 0 && <option value="">No raw materials yet</option>}
              {materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.name} ({material.unit}){material.isActive ? "" : " (archived)"}
                </option>
              ))}
            </Select>
            <div className="flex gap-2">
              <Button variant="primary" type="submit" disabled={materials.length === 0} size="sm">Show</Button>
              {target === "material" && selectedId && (
                <Link href={`/api/reports/stock-history?target=material&id=${selectedId}`} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary">Export CSV</Link>
              )}
            </div>
          </form>
          <form method="get" action="/reports/stock-history" className="grid gap-2">
            <input type="hidden" name="target" value="product" />
            <Select label="Product" name="id" defaultValue={target === "product" ? selectedId : undefined}>
              {products.length === 0 && <option value="">No products yet</option>}
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} / {product.color}{product.isActive ? "" : " (archived)"}
                </option>
              ))}
            </Select>
            <div className="flex gap-2">
              <Button variant="primary" type="submit" disabled={products.length === 0} size="sm">Show</Button>
              {target === "product" && selectedId && (
                <Link href={`/api/reports/stock-history?target=product&id=${selectedId}`} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary">Export CSV</Link>
              )}
            </div>
          </form>
        </div>
      </section>

      {!history ? (
        <p className="mt-4 text-sm text-muted-foreground">Choose a raw material or product to see its history.</p>
      ) : (
        <section className="section">
          <CardHead title={history.name} desc={`${history.detail} | Current stock: ${current === null ? "0.000" : current.toFixed(3)} ${history.unit}`} />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th className="right">Date</th>
                  <th>Reason</th>
                  <th>Reference</th>
                  <th className="right">Change</th>
                  <th className="right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {history.rows.length === 0 ? (
                  <tr><td colSpan={5} className="text-muted-foreground">No stock movements yet.</td></tr>
                ) : history.rows.map((row, index) => (
                  <tr key={`${row.date.toISOString()}-${index}`} className="border-b border-border">
                    <td className="right text-[0.75rem] whitespace-nowrap">{formatDateOnly(row.date)}</td>
                    <td>{row.reason.replaceAll("_", " ")}</td>
                    <td className="text-[0.75rem] text-muted-foreground">{row.refType} {row.refId.slice(0, 8)}</td>
                    <td className={`right font-mono ${row.change.isNegative() ? "text-danger" : ""}`}>{row.change.toFixed(3)}</td>
                    <td className="right font-mono">{row.balance.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}

import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { loadStockHistory } from "@/lib/reports";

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
    <main className="mx-auto max-w-5xl p-6">
      <p className="text-xs font-semibold tracking-widest text-slate-500">REPORTS</p>
      <h1 className="mt-1 text-2xl font-bold">Stock history</h1>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <form method="get" action="/reports/stock-history" className="grid gap-2">
            <input type="hidden" name="target" value="material" />
            <label className="grid gap-1 text-sm font-medium">
              Raw material
              <select name="id" defaultValue={target === "material" ? selectedId : ""} className="rounded border border-slate-300 px-3 py-2 font-normal">
                {materials.length === 0 && <option value="">No raw materials yet</option>}
                {materials.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.name} ({material.unit}){material.isActive ? "" : " (archived)"}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={materials.length === 0} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Show</button>
              {target === "material" && selectedId && (
                <Link href={`/api/reports/stock-history?target=material&id=${selectedId}`} className="rounded border border-slate-300 px-4 py-2 text-sm">Export CSV</Link>
              )}
            </div>
          </form>
          <form method="get" action="/reports/stock-history" className="grid gap-2">
            <input type="hidden" name="target" value="product" />
            <label className="grid gap-1 text-sm font-medium">
              Product
              <select name="id" defaultValue={target === "product" ? selectedId : ""} className="rounded border border-slate-300 px-3 py-2 font-normal">
                {products.length === 0 && <option value="">No products yet</option>}
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} / {product.color}{product.isActive ? "" : " (archived)"}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={products.length === 0} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Show</button>
              {target === "product" && selectedId && (
                <Link href={`/api/reports/stock-history?target=product&id=${selectedId}`} className="rounded border border-slate-300 px-4 py-2 text-sm">Export CSV</Link>
              )}
            </div>
          </form>
        </div>
      </section>

      {!history ? (
        <p className="mt-6 text-sm text-slate-600">Choose a raw material or product to see its history.</p>
      ) : (
        <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">{history.name}</h2>
            <p className="text-sm text-slate-600">
              {history.detail} | Current stock: <span className="font-mono font-semibold">{current === null ? "0.000" : current.toFixed(3)}</span> {history.unit}
            </p>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Reason</th>
                  <th className="py-2 pr-4">Reference</th>
                  <th className="py-2 pr-4 text-right">Change</th>
                  <th className="py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {history.rows.length === 0 ? (
                  <tr><td colSpan={5} className="py-4 text-slate-500">No stock movements yet.</td></tr>
                ) : history.rows.map((row, index) => (
                  <tr key={`${row.date.toISOString()}-${index}`} className="border-b border-slate-100">
                    <td className="py-2 pr-4 whitespace-nowrap">{formatDateOnly(row.date)}</td>
                    <td className="py-2 pr-4">{row.reason.replaceAll("_", " ")}</td>
                    <td className="py-2 pr-4 text-slate-600">{row.refType} {row.refId.slice(0, 8)}</td>
                    <td className={`py-2 pr-4 text-right font-mono ${row.change.isNegative() ? "text-red-700" : ""}`}>{row.change.toFixed(3)}</td>
                    <td className="py-2 text-right font-mono">{row.balance.toFixed(3)}</td>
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

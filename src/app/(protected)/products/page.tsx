import Link from "next/link";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { currentStock } from "@/lib/stock";
import { ProductForm } from "./product-form";
import { ProductActiveToggle } from "./active-toggle";
import { Card, CardHead } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const GST_LABELS: Record<string, string> = {
  ZERO: "0%",
  FIVE: "5%",
  TWELVE: "12%",
  EIGHTEEN: "18%",
  TWENTY_EIGHT: "28%"
};

export const dynamic = "force-dynamic";

export default async function ProductsPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string; add?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const showAdd = params.add === "1";

  const rows = await prisma.product.findMany({
    where: query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { color: { contains: query, mode: "insensitive" } }
          ]
        }
      : undefined,
    orderBy: [{ name: "asc" }, { color: "asc" }]
  });
  const stock = rows.length === 0
    ? new Map<string, Decimal>()
    : await prisma.$transaction((tx) =>
        currentStock(tx, rows.map((product) => ({ productId: product.id, change: new Decimal(0) })))
      );

  return (
    <main className="page">
      <div className="section-head">
        <div>
          <p className="small">MASTER DATA</p>
          <h1>Products</h1>
        </div>
        <Link href="/products?add=1" className="rounded border border-blue-900 bg-blue-900 text-white px-4 py-2 text-sm font-medium">+ Add product</Link>
      </div>

      {showAdd && (
        <section className="section">
          <CardHead title="Add a product" actions={<Link href="/products" className="text-sm text-slate-600 underline">Cancel</Link>} />
          <div className="mt-3">
            <ProductForm />
          </div>
        </section>
      )}

      <section className="section">
        <CardHead title="All products" desc={query ? `Showing results for "${query}"` : undefined} />
        <form method="get" action="/products" className="flex flex-wrap items-end gap-3 mb-4">
          <Input label="Search" id="search" name="q" defaultValue={query} placeholder="Product name or colour" />
          <button type="submit" className="rounded border border-blue-900 bg-blue-900 text-white px-4 py-2 text-sm font-medium">Search</button>
          {query && <Link href="/products" className="px-1 py-2 text-sm text-slate-600 underline">Clear</Link>}
        </form>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Product</th>
                <th className="right">Selling price</th>
                <th className="right">Available stock</th>
                <th className="right">GST</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={6} className="text-slate-600">No products found.</td></tr>
              ) : rows.map((product) => {
                const quantity = stock.get(`product:${product.id}`) ?? new Decimal(0);
                return (
                  <tr key={product.id} className="border-b border-slate-100">
                    <td>
                      <Link href={`/products/${product.id}`} className="hover:underline font-medium">{product.name}</Link>
                      <div className="small">{product.color}</div>
                    </td>
                    <td className="num">{product.sellingPrice.toFixed(2)}</td>
                    <td className={`num ${quantity.isZero() ? "red" : ""}`}>{quantity.toString()}</td>
                    <td className="num">{GST_LABELS[product.gstRate] ?? product.gstRate}</td>
                    <td>{product.isActive ? <span className="green">Active</span> : <span className="red">Archived</span>}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Link href={`/products/${product.id}`} className="text-xs underline">Edit</Link>
                        <ProductActiveToggle id={product.id} isActive={product.isActive} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 small text-slate-600">{rows.length} product{rows.length === 1 ? "" : "s"}</p>
      </section>
    </main>
  );
}

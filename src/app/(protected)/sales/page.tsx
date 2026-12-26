import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { SaleRowAction } from "./row-action";

export const dynamic = "force-dynamic";

export default async function SalesPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const showDeleted = params.status === "deleted";

  const sales = await prisma.sale.findMany({
    where: showDeleted ? { deletedAt: { not: null } } : { deletedAt: null },
    include: { party: true, items: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 100
  });

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold tracking-widest text-slate-500">SALES</p>
          <h1 className="mt-1 text-2xl font-bold">Sales</h1>
        </div>
        <Link href="/sales/new" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">
          New sale
        </Link>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{showDeleted ? "Deleted sales" : "Recent sales"}</h2>
          <form method="get" action="/sales" className="flex items-end gap-2">
            <select name="status" defaultValue={showDeleted ? "deleted" : "active"} className="rounded border border-slate-300 px-2 py-1 text-sm">
              <option value="active">Active</option>
              <option value="deleted">Deleted</option>
            </select>
            <button type="submit" className="rounded border border-slate-300 px-3 py-1 text-sm">Show</button>
          </form>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Invoice no.</th>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Customer</th>
                <th className="py-2 pr-4">Place of supply</th>
                <th className="py-2 pr-4">GST</th>
                <th className="py-2 pr-4 text-right">Grand total</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {sales.length === 0 ? (
                <tr><td colSpan={7} className="py-4 text-slate-500">No sales found.</td></tr>
              ) : sales.map((sale) => (
                <tr key={sale.id} className="border-b border-slate-100">
                  <td className="py-2 pr-4">
                    <Link href={`/sales/${sale.id}/invoice`} className="font-medium underline">{sale.invoiceNo}</Link>
                    {sale.deletedAt && <span className="ml-2 text-xs font-semibold text-red-700">CANCELLED</span>}
                  </td>
                  <td className="py-2 pr-4">{formatDateOnly(sale.date)}</td>
                  <td className="py-2 pr-4">{sale.party.name}</td>
                  <td className="py-2 pr-4">{sale.placeOfSupplyState}</td>
                  <td className="py-2 pr-4">{sale.isGst ? "Yes" : "No"}</td>
                  <td className="py-2 pr-4 text-right font-mono">{sale.grandTotal.toFixed(2)}</td>
                  <td className="py-2">
                    <div className="flex items-center gap-2">
                      <Link href={`/sales/${sale.id}/invoice`} className="rounded border border-slate-300 px-3 py-1 text-xs font-medium">
                        Invoice
                      </Link>
                      {!sale.deletedAt && (
                        <Link href={`/sales/${sale.id}`} className="rounded border border-slate-300 px-3 py-1 text-xs font-medium">
                          Edit
                        </Link>
                      )}
                      <SaleRowAction id={sale.id} deleted={Boolean(sale.deletedAt)} />
                    </div>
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

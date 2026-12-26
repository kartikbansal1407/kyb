import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { PurchaseRowAction } from "./row-action";

export const dynamic = "force-dynamic";

export default async function PurchasesPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const showDeleted = params.status === "deleted";

  const purchases = await prisma.purchase.findMany({
    where: showDeleted ? { deletedAt: { not: null } } : { deletedAt: null },
    include: { party: true, items: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 100
  });

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold tracking-widest text-slate-500">PURCHASES</p>
          <h1 className="mt-1 text-2xl font-bold">Purchases</h1>
        </div>
        <Link href="/purchases/new" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">
          New purchase
        </Link>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{showDeleted ? "Deleted purchases" : "Recent purchases"}</h2>
          <form method="get" action="/purchases" className="flex items-end gap-2">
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
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Supplier</th>
                <th className="py-2 pr-4">Bill no.</th>
                <th className="py-2 pr-4">GST</th>
                <th className="py-2 pr-4">Items</th>
                <th className="py-2 pr-4 text-right">Grand total</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {purchases.length === 0 ? (
                <tr><td colSpan={7} className="py-4 text-slate-500">No purchases found.</td></tr>
              ) : purchases.map((purchase) => (
                <tr key={purchase.id} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{formatDateOnly(purchase.date)}</td>
                  <td className="py-2 pr-4">{purchase.party.name}</td>
                  <td className="py-2 pr-4">{purchase.supplierBillNo ?? "—"}</td>
                  <td className="py-2 pr-4">{purchase.isGst ? "Yes" : "No"}</td>
                  <td className="py-2 pr-4">{purchase.items.length}</td>
                  <td className="py-2 pr-4 text-right font-mono">{purchase.grandTotal.toFixed(2)}</td>
                  <td className="py-2">
                    <div className="flex items-center gap-2">
                      {!purchase.deletedAt && (
                        <Link href={`/purchases/${purchase.id}`} className="rounded border border-slate-300 px-3 py-1 text-xs font-medium">
                          Edit
                        </Link>
                      )}
                      <PurchaseRowAction id={purchase.id} deleted={Boolean(purchase.deletedAt)} />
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

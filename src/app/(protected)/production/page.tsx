import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { BatchRowAction } from "./row-action";

export const dynamic = "force-dynamic";

export default async function ProductionPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const showDeleted = params.status === "deleted";

  const batches = await prisma.productionBatch.findMany({
    where: showDeleted ? { deletedAt: { not: null } } : { deletedAt: null },
    include: { product: true, worker: true, materials: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 100
  });

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold tracking-widest text-slate-500">PRODUCTION</p>
          <h1 className="mt-1 text-2xl font-bold">Production batches</h1>
        </div>
        <Link href="/production/new" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">
          New batch
        </Link>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{showDeleted ? "Deleted batches" : "Recent batches"}</h2>
          <form method="get" action="/production" className="flex items-end gap-2">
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
                <th className="py-2 pr-4">Product</th>
                <th className="py-2 pr-4">Worker</th>
                <th className="py-2 pr-4 text-right">Pieces made</th>
                <th className="py-2 pr-4 text-right">Materials</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 ? (
                <tr><td colSpan={6} className="py-4 text-slate-500">No batches found.</td></tr>
              ) : batches.map((batch) => (
                <tr key={batch.id} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{formatDateOnly(batch.date)}</td>
                  <td className="py-2 pr-4">{batch.product.name} — {batch.product.color}</td>
                  <td className="py-2 pr-4">{batch.worker.name}</td>
                  <td className="py-2 pr-4 text-right font-mono">{batch.qtyMade.toString()}</td>
                  <td className="py-2 pr-4 text-right">{batch.materials.length}</td>
                  <td className="py-2">
                    <div className="flex items-center gap-2">
                      {!batch.deletedAt && (
                        <Link href={`/production/${batch.id}`} className="rounded border border-slate-300 px-3 py-1 text-xs font-medium">
                          Edit
                        </Link>
                      )}
                      <BatchRowAction id={batch.id} deleted={Boolean(batch.deletedAt)} />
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

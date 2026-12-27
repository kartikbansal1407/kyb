import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { BatchRowAction } from "./row-action";
import { Card, CardHead } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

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
    <main className="page">
      <SectionHead
        kicker="Operations"
        title="Production batches"
        desc={showDeleted ? "Deleted batches." : "All active production batches and material consumption."}
        actions={
          <Link href="/production/new" className="btn-base btn-primary">
            + New batch
          </Link>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <CardHead title={showDeleted ? "Deleted batches" : "Recent batches"} className="mb-0" />
          <form method="get" action="/production" className="flex items-center gap-2">
            <select name="status" aria-label="Filter batches status" defaultValue={showDeleted ? "deleted" : "active"} className="rounded-lg border border-input-border bg-surface text-foreground text-sm px-3 py-1.5 min-h-[36px] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
              <option value="active">Active</option>
              <option value="deleted">Deleted</option>
            </select>
            <Button variant="secondary" type="submit" size="sm">Show</Button>
          </form>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th className="right">Date</th>
                <th>Product</th>
                <th>Worker</th>
                <th className="right">Pieces made</th>
                <th className="right">Materials</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 ? (
                <tr><td colSpan={6} className="text-muted-foreground">No batches found.</td></tr>
              ) : batches.map((batch) => (
                <tr key={batch.id} className="border-b border-border">
                  <td className="right text-[0.75rem]">{formatDateOnly(batch.date)}</td>
                  <td>{batch.product.name} — {batch.product.color}</td>
                  <td>{batch.worker.name}</td>
                  <td className="right font-mono">{batch.qtyMade.toString()}</td>
                  <td className="right">{batch.materials.length}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      {!batch.deletedAt && (
                        <Link href={`/production/${batch.id}`} className="rounded-lg border border-input-border px-3 py-1 text-xs font-medium">Edit</Link>
                      )}
                      <BatchRowAction id={batch.id} deleted={Boolean(batch.deletedAt)} />
                    </div>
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

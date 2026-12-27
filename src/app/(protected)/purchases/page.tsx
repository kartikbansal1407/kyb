import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { PurchaseRowAction } from "./row-action";
import { Card, CardHead } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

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
    <main className="page">
      <SectionHead
        kicker="Operations"
        title="Purchases"
        desc={showDeleted ? "Deleted (cancelled) purchases." : "All active supplier bills and raw material purchases."}
        actions={
          <Link href="/purchases/new" className="btn-base btn-primary">
            + New purchase
          </Link>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <CardHead title={showDeleted ? "Deleted purchases" : "Recent purchases"} className="mb-0" />
          <form method="get" action="/purchases" className="flex items-center gap-2">
            <select name="status" aria-label="Filter purchases status" defaultValue={showDeleted ? "deleted" : "active"} className="rounded-lg border border-input-border bg-surface text-foreground text-sm px-3 py-1.5 min-h-[36px] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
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
                <th>Supplier</th>
                <th>Bill no.</th>
                <th>GST</th>
                <th className="right">Items</th>
                <th className="right">Grand total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {purchases.length === 0 ? (
                <tr><td colSpan={7} className="text-muted-foreground">No purchases found.</td></tr>
              ) : purchases.map((purchase) => (
                <tr key={purchase.id} className="border-b border-border">
                  <td className="right text-[0.75rem]">{formatDateOnly(purchase.date)}</td>
                  <td>{purchase.party.name}</td>
                  <td>{purchase.supplierBillNo ?? "—"}</td>
                  <td>{purchase.isGst ? "Yes" : "No"}</td>
                  <td className="right">{purchase.items.length}</td>
                  <td className="right font-mono">{purchase.grandTotal.toFixed(2)}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      {!purchase.deletedAt && (
                        <Link href={`/purchases/${purchase.id}`} className="rounded-lg border border-input-border px-3 py-1 text-xs font-medium">Edit</Link>
                      )}
                      <PurchaseRowAction id={purchase.id} deleted={Boolean(purchase.deletedAt)} />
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

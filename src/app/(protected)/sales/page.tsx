import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { SaleRowAction } from "./row-action";
import { Card, CardHead } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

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
    <main className="page">
      <SectionHead
        kicker="Operations"
        title="Sales"
        desc={showDeleted ? "Deleted (cancelled) sales." : "All active sales and tax invoices."}
        actions={
          <Link href="/sales/new" className="btn-base btn-primary">
            + New sale
          </Link>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <CardHead title={showDeleted ? "Deleted sales" : "Recent sales"} className="mb-0" />
          <form method="get" action="/sales" className="flex items-center gap-2">
            <select name="status" aria-label="Filter sales status" defaultValue={showDeleted ? "deleted" : "active"} className="rounded-lg border border-input-border bg-surface text-foreground text-sm px-3 py-1.5 min-h-[36px] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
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
                <th>Invoice no.</th>
                <th className="right">Date</th>
                <th>Customer</th>
                <th>Place of supply</th>
                <th>GST</th>
                <th className="right">Grand total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {sales.length === 0 ? (
                <tr><td colSpan={7} className="text-muted-foreground">No sales found.</td></tr>
              ) : sales.map((sale) => (
                <tr key={sale.id} className="border-b border-border">
                  <td className="font-medium">
                    <Link href={`/sales/${sale.id}/invoice`} className="hover:underline">{sale.invoiceNo}</Link>
                    {sale.deletedAt && <Badge variant="danger" className="ml-2">CANCELLED</Badge>}
                  </td>
                  <td className="right text-[0.75rem]">{formatDateOnly(sale.date)}</td>
                  <td>{sale.party.name}</td>
                  <td>{sale.placeOfSupplyState}</td>
                  <td>{sale.isGst ? "Yes" : "No"}</td>
                  <td className="right font-mono">{sale.grandTotal.toFixed(2)}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Link href={`/sales/${sale.id}/invoice`} className="rounded-lg border border-input-border px-3 py-1 text-xs font-medium">Invoice</Link>
                      {!sale.deletedAt && (
                        <Link href={`/sales/${sale.id}`} className="rounded-lg border border-input-border px-3 py-1 text-xs font-medium">Edit</Link>
                      )}
                      <SaleRowAction id={sale.id} deleted={Boolean(sale.deletedAt)} />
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

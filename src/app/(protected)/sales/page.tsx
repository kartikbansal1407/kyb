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
      <SectionHead title="Sales" desc={showDeleted ? "Deleted (cancelled) sales." : "All active sales."}>
        <Link href="/sales/new" className="rounded-lg border border-primary bg-primary text-white px-4 py-2 text-sm font-medium">New sale</Link>
      </SectionHead>

      <Card>
        <CardHead title={showDeleted ? "Deleted sales" : "Recent sales"} />
        <form method="get" action="/sales" className="flex items-end gap-2 mb-4">
            <select name="status" defaultValue={showDeleted ? "deleted" : "active"} className="rounded-lg border border-input-border bg-surface text-sm px-2 py-2 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
            <option value="active">Active</option>
            <option value="deleted">Deleted</option>
          </select>
          <Button variant="secondary" type="submit" size="sm">Show</Button>
        </form>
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

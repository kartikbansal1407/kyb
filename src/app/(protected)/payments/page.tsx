import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { PaymentRowAction } from "./row-action";
import { CardHead, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

export default async function PaymentsPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const showDeleted = params.status === "deleted";

  const payments = await prisma.payment.findMany({
    where: showDeleted ? { deletedAt: { not: null } } : { deletedAt: null },
    include: { party: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 100
  });

  return (
    <main className="page">
      <SectionHead
        kicker="Operations"
        title="Payments"
        desc={showDeleted ? "Deleted payments." : "All active customer and supplier payments."}
        actions={
          <Link href="/payments/new" className="btn-base btn-primary">
            + New payment
          </Link>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <CardHead title={showDeleted ? "Deleted payments" : "Recent payments"} className="mb-0" />
          <form method="get" action="/payments" className="flex items-center gap-2">
            <select name="status" aria-label="Filter payments status" defaultValue={showDeleted ? "deleted" : "active"} className="rounded-lg border border-input-border bg-surface text-foreground text-sm px-3 py-1.5 min-h-[36px] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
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
                <th>Party</th>
                <th>Type</th>
                <th>Direction</th>
                <th>Bucket</th>
                <th>Refund</th>
                <th className="right">Amount</th>
                <th>Note</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr><td colSpan={9} className="text-muted-foreground">No payments found.</td></tr>
              ) : payments.map((payment) => (
                <tr key={payment.id} className="border-b border-border">
                  <td className="right text-[0.75rem]">{formatDateOnly(payment.date)}</td>
                  <td>{payment.party.name}</td>
                  <td>{payment.party.type === "CUSTOMER" ? "Customer" : "Supplier"}</td>
                  <td>{payment.direction === "IN" ? "In" : "Out"}</td>
                  <td>{payment.bucket === "GST" ? "GST" : "Non-GST"}</td>
                  <td>{payment.isRefund ? "Yes" : "No"}</td>
                  <td className="right font-mono">{payment.amount.toFixed(2)}</td>
                  <td>{payment.note ?? ""}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      {!payment.deletedAt && (
                        <Link href={`/payments/${payment.id}`} className="rounded-lg border border-input-border px-3 py-1 text-xs font-medium">Edit</Link>
                      )}
                      <PaymentRowAction id={payment.id} deleted={Boolean(payment.deletedAt)} />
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

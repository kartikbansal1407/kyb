import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { PaymentRowAction } from "./row-action";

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
    <main className="mx-auto max-w-6xl p-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold tracking-widest text-slate-500">PAYMENTS</p>
          <h1 className="mt-1 text-2xl font-bold">Payments</h1>
        </div>
        <Link href="/payments/new" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">
          New payment
        </Link>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{showDeleted ? "Deleted payments" : "Recent payments"}</h2>
          <form method="get" action="/payments" className="flex items-end gap-2">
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
                <th className="py-2 pr-4">Party</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Direction</th>
                <th className="py-2 pr-4">Bucket</th>
                <th className="py-2 pr-4">Refund</th>
                <th className="py-2 pr-4 text-right">Amount</th>
                <th className="py-2 pr-4">Note</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr><td colSpan={9} className="py-4 text-slate-500">No payments found.</td></tr>
              ) : payments.map((payment) => (
                <tr key={payment.id} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{formatDateOnly(payment.date)}</td>
                  <td className="py-2 pr-4">{payment.party.name}</td>
                  <td className="py-2 pr-4">{payment.party.type === "CUSTOMER" ? "Customer" : "Supplier"}</td>
                  <td className="py-2 pr-4">{payment.direction === "IN" ? "In" : "Out"}</td>
                  <td className="py-2 pr-4">{payment.bucket === "GST" ? "GST" : "Non-GST"}</td>
                  <td className="py-2 pr-4">{payment.isRefund ? "Yes" : "No"}</td>
                  <td className="py-2 pr-4 text-right font-mono">{payment.amount.toFixed(2)}</td>
                  <td className="py-2 pr-4">{payment.note ?? ""}</td>
                  <td className="py-2">
                    <div className="flex items-center gap-2">
                      {!payment.deletedAt && (
                        <Link href={`/payments/${payment.id}`} className="rounded border border-slate-300 px-3 py-1 text-xs font-medium">
                          Edit
                        </Link>
                      )}
                      <PaymentRowAction id={payment.id} deleted={Boolean(payment.deletedAt)} />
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

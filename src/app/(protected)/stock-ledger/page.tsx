import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";

export const dynamic = "force-dynamic";

const REASONS = ["PURCHASE", "SALE", "PRODUCTION_USE", "PRODUCTION_OUTPUT", "ADJUSTMENT", "REVERSAL"] as const;
type Reason = (typeof REASONS)[number];

export default async function StockLedgerPage({
  searchParams
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const reason = typeof params.reason === "string" && (REASONS as readonly string[]).includes(params.reason)
    ? (params.reason as Reason)
    : undefined;

  const movements = await prisma.stockMovement.findMany({
    where: reason ? { reason } : {},
    include: { material: true, product: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 200
  });

  return (
    <main className="mx-auto max-w-5xl p-6">
      <p className="text-xs font-semibold tracking-widest text-slate-500">STOCK</p>
      <h1 className="mt-1 text-2xl font-bold">Stock ledger</h1>
      <p className="mt-1 text-sm text-slate-600">
        Every movement is append-only. Edits and deletes add REVERSAL rows instead of changing history.
      </p>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <form method="get" action="/stock-ledger" className="flex items-end gap-2">
          <label className="grid gap-1 text-sm font-medium">
            Reason
            <select name="reason" defaultValue={reason ?? ""} className="rounded border border-slate-300 px-3 py-2 font-normal">
              <option value="">All</option>
              {REASONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Filter</button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Item</th>
                <th className="py-2 pr-4">Change</th>
                <th className="py-2 pr-4">Reason</th>
                <th className="py-2 pr-4">Reference</th>
              </tr>
            </thead>
            <tbody>
              {movements.length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-slate-500">No stock movements yet.</td></tr>
              ) : movements.map((movement) => {
                const item = movement.material
                  ? `${movement.material.name} (${movement.material.unit})`
                  : `${movement.product?.name ?? "Unknown"} (PIECE)`;
                return (
                  <tr key={movement.id} className="border-b border-slate-100">
                    <td className="py-2 pr-4">{formatDateOnly(movement.date)}</td>
                    <td className="py-2 pr-4">{item}</td>
                    <td className="py-2 pr-4 font-mono">{movement.change.toString()}</td>
                    <td className="py-2 pr-4">{movement.reason}</td>
                    <td className="py-2 pr-4 text-xs text-slate-500">{movement.refType}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

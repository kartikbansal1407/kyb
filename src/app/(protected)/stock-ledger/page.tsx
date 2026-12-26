import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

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
    <main className="page">
      <SectionHead title="Stock ledger" desc="Every movement is append-only. Edits and deletes add REVERSAL rows instead of changing history." />

      <section className="section">
        <CardHead title="Filter movements" />
        <form method="get" action="/stock-ledger" className="flex items-end gap-2 mb-4">
          <label className="grid gap-1 text-xs font-medium">
            Reason
            <select name="reason" defaultValue={reason ?? ""} className="rounded-lg border border-input-border bg-surface text-sm px-3 py-2 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">
              <option value="">All</option>
              {REASONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-lg border border-input-border bg-surface text-sm px-3 py-2 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary">Filter</button>
        </form>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th className="right">Date</th>
                <th>Item</th>
                <th className="right">Change</th>
                <th>Reason</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {movements.length === 0 ? (
                <tr><td colSpan={5} className="text-muted-foreground">No stock movements yet.</td></tr>
              ) : movements.map((movement) => {
                const item = movement.material
                  ? `${movement.material.name} (${movement.material.unit})`
                  : `${movement.product?.name ?? "Unknown"} (PIECE)`;
                return (
                  <tr key={movement.id} className="border-b border-border">
                    <td className="right text-[0.75rem]">{formatDateOnly(movement.date)}</td>
                    <td>{item}</td>
                    <td className="right font-mono">{movement.change.toString()}</td>
                    <td>{movement.reason}</td>
                    <td className="text-[0.75rem] text-muted-foreground">{movement.refType}</td>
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

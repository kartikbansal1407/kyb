import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { Card, CardHead } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
      <SectionHead
        kicker="Insights"
        title="Stock ledger"
        desc="Every movement is append-only. Edits and deletes add REVERSAL rows instead of changing history."
      />

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
          <CardHead title="Movements" className="mb-0" />
          <form method="get" action="/stock-ledger" className="flex flex-wrap items-end gap-2">
            <Select label="Reason" name="reason" defaultValue={reason ?? ""}>
              <option value="">All reasons</option>
              {REASONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </Select>
            <Button variant="secondary" type="submit" size="sm">Filter</Button>
          </form>
        </div>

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
                  <tr key={movement.id}>
                    <td className="right text-xs whitespace-nowrap">{formatDateOnly(movement.date)}</td>
                    <td className="font-medium">{item}</td>
                    <td className="num">{movement.change.toString()}</td>
                    <td><Badge variant="outline">{movement.reason}</Badge></td>
                    <td className="text-xs text-muted-foreground">{movement.refType}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </main>
  );
}

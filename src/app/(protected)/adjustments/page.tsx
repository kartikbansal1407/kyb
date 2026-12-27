import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { AdjustmentForm } from "./adjustment-form";
import { AdjustmentRowAction } from "./row-action";
import { Card, CardHead } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

export default async function AdjustmentsPage({
  searchParams
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const showDeleted = params.status === "deleted";

  const [materials, products, adjustments] = await Promise.all([
    prisma.rawMaterial.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true }
    }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true }
    }),
    prisma.stockAdjustment.findMany({
      where: showDeleted ? { deletedAt: { not: null } } : { deletedAt: null },
      include: { material: true, product: true },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 100
    })
  ]);

  return (
    <main className="page">
      <SectionHead
        kicker="Daily work"
        title="Update stock"
        desc="Add or remove stock for any raw material or product."
      />

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <Card className="lg:col-span-5">
          <CardHead title="Update stock" desc="Positive adds stock; negative removes stock." />
          <AdjustmentForm
            materials={materials}
            products={products}
            today={formatDateOnly(todayDateOnly())}
          />
        </Card>

        <Card className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <CardHead title={showDeleted ? "Deleted updates" : "Recent stock updates"} className="mb-0" />
            <form method="get" action="/adjustments" className="flex items-center gap-2">
              <Select aria-label="Filter adjustments status" name="status" defaultValue={showDeleted ? "deleted" : "active"}>
                <option value="active">Active</option>
                <option value="deleted">Deleted</option>
              </Select>
              <Button variant="secondary" type="submit" size="sm">Show</Button>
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
                <th>Note</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {adjustments.length === 0 ? (
                <tr><td colSpan={6} className="text-muted-foreground">No adjustments found.</td></tr>
              ) : adjustments.map((adjustment) => {
                const item = adjustment.material
                  ? `${adjustment.material.name} (${adjustment.material.unit})`
                  : adjustment.product?.name ?? "Unknown";
                return (
                  <tr key={adjustment.id} className="border-b border-border">
                    <td className="right text-[0.75rem]">{formatDateOnly(adjustment.date)}</td>
                    <td>{item}</td>
                    <td className="right font-mono">{adjustment.change.toString()}</td>
                    <td>{adjustment.reason}</td>
                    <td>{adjustment.note ?? ""}</td>
                    <td>
                      <AdjustmentRowAction id={adjustment.id} deleted={Boolean(adjustment.deletedAt)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      </div>
    </main>
  );
}

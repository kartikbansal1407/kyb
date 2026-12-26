import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { PurchaseForm } from "../purchase-form";
import { Card, CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

export default async function EditPurchasePage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSession();
  const { id } = await params;

  const [settings, purchase] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.purchase.findUnique({
      where: { id },
      include: { items: true }
    })
  ]);
  if (!purchase || purchase.deletedAt) notFound();

  const [suppliers, activeMaterials] = await Promise.all([
    prisma.party.findMany({
      where: { type: "SUPPLIER" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, state: true }
    }),
    prisma.rawMaterial.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true }
    })
  ]);
  const materialMap = new Map(activeMaterials.map((material) => [material.id, material]));
  const missingIds = [...new Set(purchase.items.map((item) => item.materialId))].filter((materialId) => !materialMap.has(materialId));
  if (missingIds.length > 0) {
    const extra = await prisma.rawMaterial.findMany({
      where: { id: { in: missingIds } },
      select: { id: true, name: true, unit: true }
    });
    for (const material of extra) materialMap.set(material.id, material);
  }
  const materials = [...materialMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <main className="page">
      <SectionHead title="Edit purchase" desc="The supplier, bill number and items can be changed; stock is re-calculated on save.">
        <Link href="/purchases" className="text-sm text-muted-foreground underline hover:text-primary">Back to purchases</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="Edit purchase" />
        <PurchaseForm
          suppliers={suppliers}
          materials={materials}
          businessState={settings?.state ?? ""}
          today={formatDateOnly(todayDateOnly())}
          initial={{
            id: purchase.id,
            partyId: purchase.partyId,
            date: formatDateOnly(purchase.date),
            supplierBillNo: purchase.supplierBillNo ?? "",
            isGst: purchase.isGst,
            pricesIncludeGst: purchase.pricesIncludeGst,
            roundOff: purchase.roundOff.toFixed(2),
            items: purchase.items.map((item) => ({
              materialId: item.materialId,
              quantity: item.quantity.toString(),
              rate: item.rate.toFixed(2),
              gstRate: item.gstRate
            }))
          }}
        />
      </section>
    </main>
  );
}

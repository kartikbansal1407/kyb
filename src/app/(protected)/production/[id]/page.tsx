import Decimal from "decimal.js";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { currentStock } from "@/lib/stock";
import { BatchForm } from "../batch-form";
import { CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditBatchPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const batch = await prisma.productionBatch.findUnique({
    where: { id },
    include: { materials: { include: { material: true } } }
  });
  if (!batch || batch.deletedAt) notFound();

  const [allProducts, allWorkers, allMaterials] = await Promise.all([
    prisma.product.findMany({
      orderBy: [{ name: "asc" }, { color: "asc" }],
      include: { recipe: { include: { material: true }, orderBy: { createdAt: "asc" } } }
    }),
    prisma.worker.findMany({ orderBy: { name: "asc" } }),
    prisma.rawMaterial.findMany({ orderBy: { name: "asc" }, select: { id: true } })
  ]);
  const stock = await prisma.$transaction((tx) =>
    currentStock(tx, allMaterials.map((material) => ({ materialId: material.id, change: new Decimal(0) })))
  );

  const originalUsed = Object.fromEntries(
    batch.materials.map((line) => [line.materialId, line.quantityUsed.toString()])
  );

  return (
    <main className="page">
      <SectionHead title="Edit production batch" desc="Saved batch lines keep their recipe quantities and rates. Changing only pieces uses those snapshots.">
        <Link href="/production" className="text-sm text-muted-foreground underline hover:text-primary">Back to production</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="Edit batch" />
        <BatchForm
          products={allProducts.map((product) => ({
            id: product.id,
            name: product.name,
            color: product.color,
            recipe: product.recipe.map((line) => ({
              materialId: line.materialId,
              name: line.material.name,
              unit: line.material.unit,
              qtyPerPiece: line.qtyPerPiece.toString(),
              wastagePercent: line.wastagePercent.toString()
            }))
          }))}
          workers={allWorkers.map((worker) => ({ id: worker.id, name: worker.name }))}
          stock={Object.fromEntries(
            allMaterials.map((material) => [material.id, (stock.get(`material:${material.id}`) ?? new Decimal(0)).toString()])
          )}
          originalUsed={originalUsed}
          today={formatDateOnly(todayDateOnly())}
          initial={{
            id: batch.id,
            productId: batch.productId,
            workerId: batch.workerId,
            date: formatDateOnly(batch.date),
            qtyMade: batch.qtyMade.toString(),
            materials: batch.materials.map((line) => ({
              materialId: line.materialId,
              name: line.material.name,
              unit: line.material.unit,
              qtyPerPiece: line.qtyPerPiece.toString(),
              wastagePercent: line.wastagePercent.toString()
            }))
          }}
        />
      </section>
    </main>
  );
}

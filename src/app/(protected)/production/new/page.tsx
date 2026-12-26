import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { currentStock } from "@/lib/stock";
import { BatchForm } from "../batch-form";
import { Card, CardHead } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function NewBatchPage() {
  await requireSession();
  const [products, workers, materials] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ name: "asc" }, { color: "asc" }],
      include: { recipe: { include: { material: true }, orderBy: { createdAt: "asc" } } }
    }),
    prisma.worker.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true }
    }),
    prisma.rawMaterial.findMany({
      orderBy: { name: "asc" },
      select: { id: true }
    })
  ]);

  const stock = await prisma.$transaction((tx) =>
    currentStock(tx, materials.map((material) => ({ materialId: material.id, change: new Decimal(0) })))
  );

  return (
    <main className="page">
      <div className="section-head">
        <div>
          <p className="small">PRODUCTION</p>
          <h1>New production batch</h1>
        </div>
      </div>

      <section className="section">
        <CardHead title="New batch" desc="Producing finished pieces consumes raw materials from stock." />
        <BatchForm
          products={products.map((product) => ({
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
          workers={workers}
          stock={Object.fromEntries(
            materials.map((material) => [material.id, (stock.get(`material:${material.id}`) ?? new Decimal(0)).toString()])
          )}
          originalUsed={{}}
          today={formatDateOnly(todayDateOnly())}
        />
      </section>
    </main>
  );
}

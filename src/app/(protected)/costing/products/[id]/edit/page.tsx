import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { materialRatesFor } from "@/lib/costing";
import { ProductCostingForm } from "../../../product-costing-form";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditProductCostingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  await requireSession();

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      recipe: { include: { material: true }, orderBy: { createdAt: "asc" } },
      miscCosts: { where: { isActive: true }, orderBy: { createdAt: "asc" } }
    }
  });
  if (!product) notFound();

  const materialIds = new Set([
    ...product.recipe.map((line) => line.materialId),
    ...product.recipe.map((line) => line.material.id)
  ]);

  const materials = await prisma.rawMaterial.findMany({
    where: {
      OR: [{ isActive: true }, { id: { in: [...materialIds] } }]
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, unit: true }
  });

  const rateMap = await prisma.$transaction(async (tx) => {
    const rates = await materialRatesFor(tx, materials.map((material) => material.id));
    return Object.fromEntries(
      [...rates.entries()].map(([materialId, rate]) => [materialId, rate === null ? null : rate.toString()])
    );
  });

  const initial = {
    id: product.id,
    name: product.name,
    color: product.color,
    sellingPrice: product.sellingPrice.toFixed(2),
    hsnCode: product.hsnCode,
    gstRate: product.gstRate,
    pieceRate: product.pieceRate.toFixed(2),
    recipe: product.recipe.map((line) => ({
      materialId: line.materialId,
      qtyPerPiece: line.qtyPerPiece.toString(),
      wastagePercent: line.wastagePercent.toString()
    })),
    misc: product.miscCosts.map((line) => ({
      id: line.id,
      name: line.name,
      amountPerPiece: line.amountPerPiece.toFixed(2)
    }))
  };

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div>
        <p className="text-xs font-semibold tracking-widest text-slate-500">COSTING</p>
        <h1 className="mt-1 text-2xl font-bold">Edit product costing</h1>
        <p className="mt-1 text-sm text-slate-600">
          Edit the product master fields, recipe, labour cost and miscellaneous costs together.
        </p>
      </div>
      <ProductCostingForm productId={product.id} materials={materials} rateMap={rateMap} initial={initial} />
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { currentStock } from "@/lib/stock";
import { ProductForm } from "../product-form";
import { ProductActiveToggle } from "../active-toggle";
import { RecipeForm } from "../recipe-form";
import { Card, CardHead } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const [product, materials] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: { recipe: { include: { material: true }, orderBy: { createdAt: "asc" } } }
    }),
    prisma.rawMaterial.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true, isActive: true }
    })
  ]);
  if (!product) notFound();
  const recipeMaterialIds = new Set(product.recipe.map((line) => line.materialId));
  const recipeMaterials = materials.filter((material) => material.isActive || recipeMaterialIds.has(material.id));

  const stock = await prisma.$transaction((tx) =>
    currentStock(tx, [{ productId: product.id, change: new Decimal(0) }])
  );
  const quantity = stock.get(`product:${product.id}`) ?? new Decimal(0);

  return (
    <main className="page">
      <div className="section-head">
        <div>
          <Link href="/products" className="text-sm text-slate-600 underline">Back to products</Link>
        </div>
      </div>
      <h1>{product.name} — {product.color}</h1>
      <p className="mt-1 small text-slate-600">{product.isActive ? "Active" : "Archived"} · Available stock: <span className={`font-mono ${quantity.isZero() ? "text-red-700" : ""}`}>{quantity.toString()}</span> pieces</p>

      <section className="section">
        <CardHead title="Edit product" desc="Changing the piece rate affects future batches only; saved batch labour costs keep their snapshot." />
        <div className="mt-3">
          <ProductForm
            product={{
              id: product.id,
              name: product.name,
              color: product.color,
              sellingPrice: product.sellingPrice.toFixed(2),
              pieceRate: product.pieceRate.toFixed(2),
              hsnCode: product.hsnCode,
              gstRate: product.gstRate
            }}
          />
        </div>
      </section>

      <section className="section">
        <CardHead title="Recipe" desc="Raw materials needed to make one piece." />
        <div className="mt-3">
          <RecipeForm
            productId={product.id}
            materials={recipeMaterials}
            initial={product.recipe.map((line) => ({
              materialId: line.materialId,
              qtyPerPiece: line.qtyPerPiece.toString(),
              wastagePercent: line.wastagePercent.toString()
            }))}
          />
        </div>
      </section>

      <section className="section">
        <CardHead title={product.isActive ? "Archive product" : "Reactivate product"} desc="Archived products are hidden from pickers on new entries but stay in history and reports." />
        <div className="mt-3">
          <ProductActiveToggle id={product.id} isActive={product.isActive} />
        </div>
      </section>
    </main>
  );
}

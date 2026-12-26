import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { materialRatesFor } from "@/lib/costing";
import { ProductCostingForm } from "../../product-costing-form";

export const dynamic = "force-dynamic";

export default async function NewProductCostingPage() {
  await requireSession();

  const materials = await prisma.rawMaterial.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, unit: true }
  });

  const rateMap = await prisma.$transaction(async (tx) => {
    const rates = await materialRatesFor(tx, materials.map((material) => material.id));
    return Object.fromEntries(
      [...rates.entries()].map(([materialId, rate]) => [materialId, rate === null ? null : rate.toString()])
    );
  });

  return (
    <main className="mx-auto max-w-6xl p-6">
      <div>
        <p className="text-xs font-semibold tracking-widest text-slate-500">COSTING</p>
        <h1 className="mt-1 text-2xl font-bold">Add product costing</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create a product and its costing together. Costs and margins stay in Costing.
        </p>
      </div>
      <ProductCostingForm materials={materials} rateMap={rateMap} />
    </main>
  );
}

import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { materialRatesFor } from "@/lib/costing";
import { ProductCostingForm } from "../../product-costing-form";
import { SectionHead } from "@/components/ui/section";
import { Card } from "@/components/ui/card";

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
    <main className="page">
      <SectionHead title="Add product costing" desc="Create a product and its costing together. Costs and margins stay in Costing." />

      <Card>
        <ProductCostingForm materials={materials} rateMap={rateMap} />
      </Card>
    </main>
  );
}

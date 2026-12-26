import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { MaterialForm } from "../material-form";
import { MaterialActiveToggle } from "../active-toggle";
import { CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditRawMaterialPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const material = await prisma.rawMaterial.findUnique({ where: { id } });
  if (!material) notFound();

  return (
    <main className="page">
      <SectionHead title={material.name} desc={`${material.isActive ? "Active" : "Archived"} · Unit: ${material.unit}`}>
        <Link href="/raw-materials" className="text-sm text-muted-foreground underline hover:text-primary">Back to raw materials</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="Edit raw material" desc="The unit cannot be changed once the material has any stock movement." />
        <MaterialForm
          material={{
            id: material.id,
            name: material.name,
            unit: material.unit,
            price: material.price
          }}
        />
      </section>

      <section className="section">
        <CardHead title={material.isActive ? "Archive" : "Reactivate"} desc="Archived materials are hidden from pickers on new entries but stay in history and reports." />
        <MaterialActiveToggle id={material.id} isActive={material.isActive} />
      </section>
    </main>
  );
}

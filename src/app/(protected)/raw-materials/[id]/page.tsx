import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { MaterialForm } from "../material-form";
import { MaterialActiveToggle } from "../active-toggle";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditRawMaterialPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const material = await prisma.rawMaterial.findUnique({ where: { id } });
  if (!material) notFound();

  return (
    <main className="mx-auto max-w-5xl p-6">
      <Link href="/raw-materials" className="text-sm text-slate-600 underline">Back to raw materials</Link>
      <h1 className="mt-3 text-2xl font-bold">{material.name}</h1>
      <p className="mt-1 text-sm text-slate-600">
        {material.isActive ? "Active" : "Archived"}
      </p>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Edit raw material</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600">
          The unit cannot be changed once the material has any stock movement.
        </p>
        <MaterialForm
          material={{
            id: material.id,
            name: material.name,
            unit: material.unit,
            price: material.price
          }}
        />
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">{material.isActive ? "Archive" : "Reactivate"}</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600">
          Archived materials are hidden from pickers on new entries but stay in history and reports.
        </p>
        <MaterialActiveToggle id={material.id} isActive={material.isActive} />
      </section>
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { WorkerForm } from "../worker-form";
import { WorkerActiveToggle } from "../active-toggle";
import { CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditWorkerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const worker = await prisma.worker.findUnique({ where: { id } });
  if (!worker) notFound();

  return (
    <main className="page">
      <SectionHead title={worker.name} desc={`${worker.isActive ? "Active" : "Archived"}`}>
        <Link href="/workers" className="text-sm text-muted-foreground underline hover:text-primary">Back to workers</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="Edit worker" />
        <div className="mt-3">
          <WorkerForm worker={{ id: worker.id, name: worker.name }} />
        </div>
      </section>

      <section className="section">
        <CardHead title={worker.isActive ? "Archive" : "Reactivate"} desc="Archived workers are hidden from pickers on new batches but stay in history and labour reports." />
        <WorkerActiveToggle id={worker.id} isActive={worker.isActive} />
      </section>
    </main>
  );
}

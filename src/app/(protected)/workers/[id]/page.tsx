import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { WorkerForm } from "../worker-form";
import { WorkerActiveToggle } from "../active-toggle";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditWorkerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const worker = await prisma.worker.findUnique({ where: { id } });
  if (!worker) notFound();

  return (
    <main className="mx-auto max-w-5xl p-6">
      <Link href="/workers" className="text-sm text-slate-600 underline">Back to workers</Link>
      <h1 className="mt-3 text-2xl font-bold">{worker.name}</h1>
      <p className="mt-1 text-sm text-slate-600">{worker.isActive ? "Active" : "Archived"}</p>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Edit worker</h2>
        <div className="mt-3">
          <WorkerForm worker={{ id: worker.id, name: worker.name }} />
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">{worker.isActive ? "Archive" : "Reactivate"}</h2>
        <p className="mb-3 mt-1 text-sm text-slate-600">
          Archived workers are hidden from pickers on new batches but stay in history and labour reports.
        </p>
        <WorkerActiveToggle id={worker.id} isActive={worker.isActive} />
      </section>
    </main>
  );
}

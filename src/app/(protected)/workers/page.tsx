import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { WorkerForm } from "./worker-form";
import { WorkerActiveToggle } from "./active-toggle";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

function buildHref(query: string, status: string, page: number): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status === "archived") params.set("status", "archived");
  if (page > 1) params.set("page", String(page));
  const queryString = params.toString();
  return queryString ? `/workers?${queryString}` : "/workers";
}

export default async function WorkersPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const status = params.status === "archived" ? "archived" : "active";
  const requestedPage = Number.parseInt(typeof params.page === "string" ? params.page : "1", 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const where = {
    isActive: status === "active",
    ...(query ? { name: { contains: query, mode: "insensitive" as const } } : {})
  };

  const [total, rows] = await Promise.all([
    prisma.worker.count({ where }),
    prisma.worker.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE
    })
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div>
        <p className="text-xs font-semibold tracking-widest text-slate-500">MASTER DATA</p>
        <h1 className="mt-1 text-2xl font-bold">Workers</h1>
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Add a worker</h2>
        <div className="mt-3">
          <WorkerForm />
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <form method="get" action="/workers" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-medium">
            Search
            <input name="q" defaultValue={query} placeholder="Worker name" className="rounded border border-slate-300 px-3 py-2 font-normal" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Show
            <select name="status" defaultValue={status} className="rounded border border-slate-300 px-3 py-2 font-normal">
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Filter</button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr><td colSpan={3} className="py-4 text-slate-500">No workers found.</td></tr>
              ) : rows.map((worker) => (
                <tr key={worker.id} className="border-b border-slate-100">
                  <td className="py-2 pr-4">
                    <Link href={`/workers/${worker.id}`} className="font-medium underline">{worker.name}</Link>
                  </td>
                  <td className="py-2 pr-4">{worker.isActive ? "Active" : "Archived"}</td>
                  <td className="py-2">
                    <div className="flex items-center gap-3">
                      <Link href={`/workers/${worker.id}`} className="text-xs underline">Edit</Link>
                      <WorkerActiveToggle id={worker.id} isActive={worker.isActive} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
          <span>Page {page} of {totalPages} ({total} total)</span>
          <div className="flex gap-3">
            {page > 1 && <Link href={buildHref(query, status, page - 1)} className="underline">Previous</Link>}
            {page < totalPages && <Link href={buildHref(query, status, page + 1)} className="underline">Next</Link>}
          </div>
        </div>
      </section>
    </main>
  );
}

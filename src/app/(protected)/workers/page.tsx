import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { WorkerForm } from "./worker-form";
import { WorkerActiveToggle } from "./active-toggle";
import { Card, CardHead } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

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
  searchParams: Promise<{ q?: string; status?: string; page?: string; add?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const status = params.status === "archived" ? "archived" : "active";
  const showAdd = params.add === "1";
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
    <main className="page">
      <SectionHead
        kicker="People"
        title="Workers"
        desc="Manage your workforce and labour payments."
        actions={
          showAdd ? (
            <Link href="/workers" className="btn-base btn-secondary">
              Cancel
            </Link>
          ) : (
            <Link href="/workers?add=1" className="btn-base btn-primary">
              + Add worker
            </Link>
          )
        }
      />

      {showAdd && (
        <Card>
          <CardHead
            title="Add a worker"
            actions={<Link href="/workers" className="text-sm font-medium text-muted-foreground hover:text-foreground underline">Cancel</Link>}
          />
          <WorkerForm />
        </Card>
      )}

      <section className="section">
        <CardHead title="All workers" desc={query ? `Showing results for "${query}"` : undefined} />
        <form method="get" action="/workers" className="flex flex-wrap items-end gap-3 mb-4">
          <Input label="Search" name="q" defaultValue={query} placeholder="Worker name" />
          <Select label="Show" name="status" defaultValue={status || undefined}>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </Select>
          <Button variant="primary" type="submit" size="sm">Filter</Button>
          {query && <Link href="/workers" className="px-1 py-2 text-xs text-muted-foreground underline">Clear</Link>}
        </form>

        <Card>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={3} className="text-muted-foreground">No workers found.</td></tr>
                ) : rows.map((worker) => (
                  <tr key={worker.id} className="border-b border-border">
                    <td className="font-medium">
                      <Link href={`/workers/${worker.id}`} className="hover:underline">{worker.name}</Link>
                    </td>
                    <td>
                      <Badge variant={worker.isActive ? "success" : "danger"}>
                        {worker.isActive ? "Active" : "Archived"}
                      </Badge>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Link href={`/workers/${worker.id}`} className="text-xs underline hover:text-primary">Edit</Link>
                        <WorkerActiveToggle id={worker.id} isActive={worker.isActive} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>Page {page} of {totalPages} ({total} total)</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={buildHref(query, status, page - 1)} className="underline hover:text-primary">Previous</Link>}
            {page < totalPages && <Link href={buildHref(query, status, page + 1)} className="underline hover:text-primary">Next</Link>}
          </div>
        </div>
      </section>
    </main>
  );
}

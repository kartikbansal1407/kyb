import Link from "next/link";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { currentStock } from "@/lib/stock";
import { MaterialForm } from "./material-form";
import { MaterialActiveToggle } from "./active-toggle";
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
  return queryString ? `/raw-materials?${queryString}` : "/raw-materials";
}

export default async function RawMaterialsPage({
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
    prisma.rawMaterial.count({ where }),
    prisma.rawMaterial.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE
    })
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const stock = rows.length === 0
    ? new Map<string, Decimal>()
    : await prisma.$transaction((tx) =>
        currentStock(tx, rows.map((material) => ({ materialId: material.id, change: new Decimal(0) })))
      );

  return (
    <main className="page">
      <SectionHead
        kicker="Catalogue"
        title="Raw materials"
        desc="Manage your raw material inventory."
        actions={
          showAdd ? (
            <Link href="/raw-materials" className="btn-base btn-secondary">
              Cancel
            </Link>
          ) : (
            <Link href="/raw-materials?add=1" className="btn-base btn-primary">
              + Add material
            </Link>
          )
        }
      />

      {showAdd && (
        <Card>
          <CardHead
            title="Add a raw material"
            actions={<Link href="/raw-materials" className="text-sm font-medium text-muted-foreground hover:text-foreground underline">Cancel</Link>}
          />
          <MaterialForm />
        </Card>
      )}

      <section className="section">
        <CardHead title="All materials" desc={query ? `Showing results for "${query}"` : undefined} />
        <form method="get" action="/raw-materials" className="flex flex-wrap items-end gap-3 mb-4">
          <Input label="Search" name="q" defaultValue={query} placeholder="Material name" />
          <Select label="Show" name="status" defaultValue={status || undefined}>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </Select>
          <Button variant="primary" type="submit" size="sm">Filter</Button>
          {query && <Link href="/raw-materials" className="px-1 py-2 text-xs text-muted-foreground underline">Clear</Link>}
        </form>

        <Card>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Unit</th>
                  <th className="right">Default price</th>
                  <th className="right">In stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={6} className="text-muted-foreground">No raw materials found.</td></tr>
                ) :
                  rows.map((material) => {
                    const quantity = stock.get(`material:${material.id}`) ?? new Decimal(0);
                    return (
                      <tr key={material.id} className="border-b border-border">
                        <td>
                          <Link href={`/raw-materials/${material.id}`} className="hover:underline font-medium">{material.name}</Link>
                        </td>
                        <td>{material.unit}</td>
                        <td className="right font-mono">{material.price ? material.price.toFixed(2) : "—"}</td>
                        <td className={`right font-mono ${quantity.isZero() ? "text-danger" : ""}`}>
                          {quantity.toString()} {material.unit}
                        </td>
                        <td>
                          <Badge variant={material.isActive ? "success" : "danger"}>
                            {material.isActive ? "Active" : "Archived"}
                          </Badge>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <Link href={`/raw-materials/${material.id}`} className="text-xs underline hover:text-primary">Edit</Link>
                            <MaterialActiveToggle id={material.id} isActive={material.isActive} />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                }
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

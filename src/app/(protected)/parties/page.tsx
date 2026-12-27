import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { PartyForm } from "./party-form";
import { PartyActiveToggle } from "./active-toggle";
import { Card, CardHead } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

function buildHref(query: string, status: string, type: string, page: number): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status === "archived") params.set("status", "archived");
  if (type === "SUPPLIER" || type === "CUSTOMER") params.set("type", type);
  if (page > 1) params.set("page", String(page));
  const queryString = params.toString();
  return queryString ? `/parties?${queryString}` : "/parties";
}

export default async function PartiesPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string; status?: string; type?: string; page?: string; add?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const status = params.status === "archived" ? "archived" : "active";
  const showAdd = params.add === "1";
  const type = params.type === "SUPPLIER" || params.type === "CUSTOMER" ? params.type : "";
  const requestedPage = Number.parseInt(typeof params.page === "string" ? params.page : "1", 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const where = {
    isActive: status === "active",
    ...(type ? { type: type as "SUPPLIER" | "CUSTOMER" } : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" as const } },
            { phone: { contains: query, mode: "insensitive" as const } },
            { gstin: { contains: query, mode: "insensitive" as const } }
          ]
        }
      : {})
  };

  const [total, rows] = await Promise.all([
    prisma.party.count({ where }),
    prisma.party.findMany({
      where,
      orderBy: [{ name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE
    })
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="page">
      <SectionHead
        kicker="People"
        title="Parties"
        desc="Customers and suppliers with opening balances."
        actions={
          showAdd ? (
            <Link href="/parties" className="btn-base btn-secondary">
              Cancel
            </Link>
          ) : (
            <Link href="/parties?add=1" className="btn-base btn-primary">
              + Add party
            </Link>
          )
        }
      />

      {showAdd && (
        <Card>
          <CardHead
            title="Add a party"
            actions={<Link href="/parties" className="text-sm font-medium text-muted-foreground hover:text-foreground underline">Cancel</Link>}
          />
          <PartyForm today={formatDateOnly(todayDateOnly())} />
        </Card>
      )}

      <section className="section">
        <CardHead title="All parties" desc={query ? `Showing results for "${query}"` : undefined} />
        <form method="get" action="/parties" className="flex flex-wrap items-end gap-3 mb-4">
          <Input label="Search" name="q" defaultValue={query} placeholder="Name, phone or GSTIN" />
          <Select label="Type" name="type" defaultValue={type || undefined}>
            <option value="">All</option>
            <option value="CUSTOMER">Customers</option>
            <option value="SUPPLIER">Suppliers</option>
          </Select>
          <Select label="Show" name="status" defaultValue={status || undefined}>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </Select>
          <Button variant="primary" type="submit" size="sm">Filter</Button>
          {query && <Link href="/parties" className="px-1 py-2 text-xs text-muted-foreground underline">Clear</Link>}
        </form>

        <Card>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Phone</th>
                  <th>State</th>
                  <th>GSTIN</th>
                  <th className="right">Opening GST</th>
                  <th className="right">Opening non-GST</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={9} className="text-muted-foreground">No parties found.</td></tr>
                ) : rows.map((party) => (
                  <tr key={party.id} className="border-b border-border">
                    <td>
                      <Link href={`/parties/${party.id}`} className="hover:underline font-medium">{party.name}</Link>
                    </td>
                    <td>{party.type === "CUSTOMER" ? "Customer" : "Supplier"}</td>
                    <td>{party.phone}</td>
                    <td>{party.state}</td>
                    <td>{party.gstin ?? "—"}</td>
                    <td className="right font-mono">{party.openingBalanceGst.toFixed(2)}</td>
                    <td className="right font-mono">{party.openingBalanceNonGst.toFixed(2)}</td>
                    <td>
                      <Badge variant={party.isActive ? "success" : "danger"}>
                        {party.isActive ? "Active" : "Archived"}
                      </Badge>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Link href={`/parties/${party.id}`} className="text-xs underline hover:text-primary">Edit</Link>
                        <PartyActiveToggle id={party.id} isActive={party.isActive} />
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
            {page > 1 && <Link href={buildHref(query, status, type, page - 1)} className="underline hover:text-primary">Previous</Link>}
            {page < totalPages && <Link href={buildHref(query, status, type, page + 1)} className="underline hover:text-primary">Next</Link>}
          </div>
        </div>
      </section>
    </main>
  );
}

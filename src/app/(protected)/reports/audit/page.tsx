import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CardHead, Card } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

const ACTIONS = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILURE",
  "CREATE",
  "UPDATE",
  "DELETE",
  "RESTORE",
  "ARCHIVE",
  "LOGOUT_ALL",
  "RECOVERY_CLI"
];

const PAGE_SIZE = 50;

export default async function AuditPage({
  searchParams
}: {
  searchParams: Promise<{ entity?: string; action?: string; page?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const entity = (params.entity ?? "").trim();
  const action = params.action && ACTIONS.includes(params.action) ? params.action : "";
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const where: Prisma.AuditLogWhereInput = {};
  if (entity) where.entity = { contains: entity, mode: "insensitive" };
  if (action) where.action = action as Prisma.AuditLogWhereInput["action"];

  const total = await prisma.auditLog.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  const entries = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE
  });

  const query = (nextPage: number) => {
    const search = new URLSearchParams();
    if (entity) search.set("entity", entity);
    if (action) search.set("action", action);
    search.set("page", String(nextPage));
    return `/reports/audit?${search.toString()}`;
  };

  return (
    <main className="page">
      <SectionHead title="Audit log" desc={`${total} entries. Passwords and password hashes are never stored in the log.`} />

      <section className="section">
        <CardHead title="Filter entries" />
        <form method="get" action="/reports/audit" className="flex flex-wrap items-end gap-3 mb-4">
          <Input label="Entity" name="entity" defaultValue={entity} placeholder="Sale" />
          <Select label="Action" name="action" defaultValue={action || undefined}>
            <option value="">All actions</option>
            {ACTIONS.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
          </Select>
          <Button variant="primary" type="submit" size="sm">Show</Button>
          <Link href="/api/reports/audit" className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary">Export CSV</Link>
        </form>

        <Card>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th className="right">When</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th className="right">Entity ID</th>
                  <th>Changes</th>
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 ? (
                  <tr><td colSpan={5} className="text-muted-foreground">No audit entries found.</td></tr>
                ) : entries.map((entry) => (
                  <tr key={entry.id} className="border-b border-border align-top">
                    <td className="right text-[0.75rem] whitespace-nowrap">{entry.createdAt.toISOString().slice(0, 19).replace("T", " ")} UTC</td>
                    <td>{entry.action}</td>
                    <td>{entry.entity}</td>
                    <td className="right font-mono text-[0.75rem]">{entry.entityId ?? ""}</td>
                    <td>
                      {(entry.before !== null || entry.after !== null) ? (
                        <details className="group">
                          <summary className="cursor-pointer text-[0.75rem] underline underline-offset-4 group-hover:text-primary">Show</summary>
                          <div className="mt-2 grid gap-2">
                            {entry.before !== null && (
                              <div>
                                <p className="text-[0.75rem] font-semibold text-muted-foreground">Before</p>
                                <pre className="max-h-48 overflow-auto rounded bg-secondary p-2 text-[0.75rem]">{JSON.stringify(entry.before, null, 2)}</pre>
                              </div>
                            )}
                            {entry.after !== null && (
                              <div>
                                <p className="text-[0.75rem] font-semibold text-muted-foreground">After</p>
                                <pre className="max-h-48 overflow-auto rounded bg-secondary p-2 text-[0.75rem]">{JSON.stringify(entry.after, null, 2)}</pre>
                              </div>
                            )}
                          </div>
                        </details>
                      ) : (
                        <span className="text-[0.75rem] text-muted-foreground">None</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm">
            <Link href={query(Math.max(1, page - 1))} className={page <= 1 ? "text-muted-foreground pointer-events-none" : "underline hover:text-primary"}>Previous</Link>
            <span className="text-muted-foreground">Page {page} of {pages}</span>
            <Link href={query(Math.min(pages, page + 1))} className={page >= pages ? "text-muted-foreground pointer-events-none" : "underline hover:text-primary"}>Next</Link>
          </div>
        </Card>
      </section>
    </main>
  );
}

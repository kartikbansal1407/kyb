import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";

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
    <main className="mx-auto max-w-6xl p-6">
      <p className="text-xs font-semibold tracking-widest text-slate-500">REPORTS</p>
      <h1 className="mt-1 text-2xl font-bold">Audit log</h1>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <form method="get" action="/reports/audit" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-medium">
            Entity
            <input name="entity" defaultValue={entity} placeholder="Sale" className="rounded border border-slate-300 px-3 py-2 font-normal" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Action
            <select name="action" defaultValue={action} className="rounded border border-slate-300 px-3 py-2 font-normal">
              <option value="">All actions</option>
              {ACTIONS.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
            </select>
          </label>
          <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Show</button>
          <Link href="/api/reports/audit" className="rounded border border-slate-300 px-4 py-2 text-sm">Export CSV</Link>
        </form>
        <p className="mt-2 text-xs text-slate-500">{total} entries. Passwords and password hashes are never stored in the log.</p>
      </section>

      <section className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white p-5">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-2 pr-4">When</th>
              <th className="py-2 pr-4">Action</th>
              <th className="py-2 pr-4">Entity</th>
              <th className="py-2 pr-4">Entity ID</th>
              <th className="py-2">Changes</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr><td colSpan={5} className="py-4 text-slate-500">No audit entries found.</td></tr>
            ) : entries.map((entry) => (
              <tr key={entry.id} className="border-b border-slate-100 align-top">
                <td className="py-2 pr-4 whitespace-nowrap">{entry.createdAt.toISOString().slice(0, 19).replace("T", " ")} UTC</td>
                <td className="py-2 pr-4">{entry.action}</td>
                <td className="py-2 pr-4">{entry.entity}</td>
                <td className="py-2 pr-4 font-mono text-xs">{entry.entityId ?? ""}</td>
                <td className="py-2">
                  {(entry.before !== null || entry.after !== null) ? (
                    <details>
                      <summary className="cursor-pointer text-xs underline">Show</summary>
                      <div className="mt-2 grid gap-2">
                        {entry.before !== null && (
                          <div>
                            <p className="text-xs font-semibold text-slate-600">Before</p>
                            <pre className="max-h-60 overflow-auto rounded bg-slate-50 p-2 text-xs">{JSON.stringify(entry.before, null, 2)}</pre>
                          </div>
                        )}
                        {entry.after !== null && (
                          <div>
                            <p className="text-xs font-semibold text-slate-600">After</p>
                            <pre className="max-h-60 overflow-auto rounded bg-slate-50 p-2 text-xs">{JSON.stringify(entry.after, null, 2)}</pre>
                          </div>
                        )}
                      </div>
                    </details>
                  ) : (
                    <span className="text-xs text-slate-400">None</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex items-center justify-between text-sm">
          <Link href={query(Math.max(1, page - 1))} className={page <= 1 ? "pointer-events-none text-slate-300" : "underline"}>Previous</Link>
          <span className="text-slate-600">Page {page} of {pages}</span>
          <Link href={query(Math.min(pages, page + 1))} className={page >= pages ? "pointer-events-none text-slate-300" : "underline"}>Next</Link>
        </div>
      </section>
    </main>
  );
}

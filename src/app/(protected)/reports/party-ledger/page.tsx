import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly } from "@/lib/dates";
import { loadPartyLedger } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default async function PartyLedgerPage({
  searchParams
}: {
  searchParams: Promise<{ party?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const parties = await prisma.party.findMany({
    orderBy: [{ type: "asc" }, { name: "asc" }],
    select: { id: true, type: true, name: true, isActive: true }
  });

  const selected = parties.find((party) => party.id === params.party) ?? parties[0];
  const ledger = selected ? await loadPartyLedger(selected.id) : null;

  if (!selected || !ledger) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <p className="text-xs font-semibold tracking-widest text-muted-foreground">REPORTS</p>
        <h1 className="mt-1 text-2xl font-bold">Party ledger</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Add a party first. <Link href="/parties" className="underline">Go to parties</Link>
        </p>
      </main>
    );
  }

  const current = ledger.rows[ledger.rows.length - 1]!;

  return (
    <main className="mx-auto max-w-6xl p-6">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground">REPORTS</p>
      <h1 className="mt-1 text-2xl font-bold">Party ledger</h1>

      <section className="mt-6 rounded-lg border border-border bg-surface p-5">
        <form method="get" action="/reports/party-ledger" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-medium">
            Party
            <select name="party" defaultValue={selected.id} className="w-80 rounded border border-input-border px-3 py-2 font-normal">
              {parties.map((party) => (
                <option key={party.id} value={party.id}>
                  {party.type === "CUSTOMER" ? "Customer" : "Supplier"} - {party.name}{party.isActive ? "" : " (archived)"}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Show</button>
          <Link
            href={`/api/reports/party-ledger?party=${selected.id}`}
            className="rounded border border-slate-300 px-4 py-2 text-sm"
          >
            Export CSV
          </Link>
        </form>
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded border border-border p-3 text-sm">
            <dt className="text-muted-foreground">GST balance</dt>
            <dd className={`font-mono text-lg ${current.gstBalance.isNegative() ? "text-red-700" : ""}`}>{current.gstBalance.toFixed(2)}</dd>
          </div>
          <div className="rounded border border-border p-3 text-sm">
            <dt className="text-muted-foreground">Non-GST balance</dt>
            <dd className={`font-mono text-lg ${current.nonGstBalance.isNegative() ? "text-red-700" : ""}`}>{current.nonGstBalance.toFixed(2)}</dd>
          </div>
          <div className="rounded border border-border p-3 text-sm">
            <dt className="text-muted-foreground">Total balance</dt>
            <dd className={`font-mono text-lg ${current.gstBalance.plus(current.nonGstBalance).isNegative() ? "text-red-700" : ""}`}>
              {current.gstBalance.plus(current.nonGstBalance).toFixed(2)}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">Positive means the party owes the business. Negative means the business owes the party.</p>
      </section>

      <section className="mt-6 overflow-x-auto rounded-lg border border-border bg-surface p-5">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th className="py-2 pr-4">Date</th>
              <th className="py-2 pr-4">Description</th>
              <th className="py-2 pr-4">Reference</th>
              <th className="py-2 pr-4 text-right">GST amount</th>
              <th className="py-2 pr-4 text-right">Non-GST amount</th>
              <th className="py-2 pr-4 text-right">GST balance</th>
              <th className="py-2 text-right">Non-GST balance</th>
            </tr>
          </thead>
          <tbody>
            {ledger.rows.map((row, index) => (
              <tr key={`${row.date.toISOString()}-${index}`} className={`border-b border-border ${index === 0 ? "font-medium" : ""}`}>
                <td className="py-2 pr-4 whitespace-nowrap">{formatDateOnly(row.date)}</td>
                <td className="py-2 pr-4">{row.description}</td>
                <td className="py-2 pr-4">{row.ref ?? ""}</td>
                <td className={`py-2 pr-4 text-right font-mono ${row.gstAmount.isNegative() ? "text-red-700" : ""}`}>{row.gstAmount.toFixed(2)}</td>
                <td className={`py-2 pr-4 text-right font-mono ${row.nonGstAmount.isNegative() ? "text-red-700" : ""}`}>{row.nonGstAmount.toFixed(2)}</td>
                <td className={`py-2 pr-4 text-right font-mono ${row.gstBalance.isNegative() ? "text-red-700" : ""}`}>{row.gstBalance.toFixed(2)}</td>
                <td className={`py-2 text-right font-mono ${row.nonGstBalance.isNegative() ? "text-red-700" : ""}`}>{row.nonGstBalance.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

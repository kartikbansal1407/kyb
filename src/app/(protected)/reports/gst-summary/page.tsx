import Link from "next/link";
import { requireSession } from "@/lib/session";
import { financialYearStartDate, formatDateOnly, parseDateOnly, todayDateOnly } from "@/lib/dates";
import { loadGstSummary } from "@/lib/reports";

export const dynamic = "force-dynamic";

export default async function GstSummaryPage({
  searchParams
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const today = todayDateOnly();

  let from = financialYearStartDate(today);
  let to = today;
  if (params.from) {
    try {
      from = parseDateOnly(params.from);
    } catch {
      // Keep the default start date.
    }
  }
  if (params.to) {
    try {
      to = parseDateOnly(params.to);
    } catch {
      // Keep the default end date.
    }
  }
  if (from.getTime() > to.getTime()) {
    const swap = from;
    from = to;
    to = swap;
  }

  const summary = await loadGstSummary(from, to);

  const renderRows = (rows: typeof summary.output, kind: "OUTPUT" | "INPUT") => (
    <tbody>
      {rows.length === 0 ? (
        <tr><td colSpan={7} className="py-4 text-slate-500">No GST {kind === "OUTPUT" ? "sales" : "purchases"} in this period.</td></tr>
      ) : rows.map((row) => (
        <tr key={`${kind}-${row.month}-${row.ratePercent.toFixed(2)}`} className="border-b border-slate-100">
          <td className="py-2 pr-4 whitespace-nowrap">{row.month}</td>
          <td className="py-2 pr-4 text-right font-mono">{row.ratePercent.toFixed(0)}%</td>
          <td className="py-2 pr-4 text-right font-mono">{row.taxable.toFixed(2)}</td>
          <td className="py-2 pr-4 text-right font-mono">{row.cgst.toFixed(2)}</td>
          <td className="py-2 pr-4 text-right font-mono">{row.sgst.toFixed(2)}</td>
          <td className="py-2 pr-4 text-right font-mono">{row.igst.toFixed(2)}</td>
          <td className="py-2 text-right font-mono font-medium">{row.totalTax.toFixed(2)}</td>
        </tr>
      ))}
    </tbody>
  );

  return (
    <main className="mx-auto max-w-6xl p-6">
      <p className="text-xs font-semibold tracking-widest text-slate-500">REPORTS</p>
      <h1 className="mt-1 text-2xl font-bold">GST summary</h1>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <form method="get" action="/reports/gst-summary" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-medium">
            From
            <input type="date" name="from" defaultValue={formatDateOnly(from)} className="rounded border border-slate-300 px-3 py-2 font-normal" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            To
            <input type="date" name="to" defaultValue={formatDateOnly(to)} className="rounded border border-slate-300 px-3 py-2 font-normal" />
          </label>
          <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Show</button>
          <Link
            href={`/api/reports/gst-summary?from=${formatDateOnly(from)}&to=${formatDateOnly(to)}`}
            className="rounded border border-slate-300 px-4 py-2 text-sm"
          >
            Export CSV
          </Link>
        </form>
        <dl className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded border border-slate-200 p-3 text-sm">
            <dt className="text-slate-600">Output tax</dt>
            <dd className="font-mono text-lg">{summary.outputTotals.totalTax.toFixed(2)}</dd>
          </div>
          <div className="rounded border border-slate-200 p-3 text-sm">
            <dt className="text-slate-600">Input tax</dt>
            <dd className="font-mono text-lg">{summary.inputTotals.totalTax.toFixed(2)}</dd>
          </div>
          <div className="rounded border border-slate-200 p-3 text-sm">
            <dt className="text-slate-600">Output minus input</dt>
            <dd className={`font-mono text-lg ${summary.netTax.isNegative() ? "text-red-700" : ""}`}>{summary.netTax.toFixed(2)}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Output tax (GST sales)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Month</th>
                <th className="py-2 pr-4 text-right">Rate</th>
                <th className="py-2 pr-4 text-right">Taxable</th>
                <th className="py-2 pr-4 text-right">CGST</th>
                <th className="py-2 pr-4 text-right">SGST</th>
                <th className="py-2 pr-4 text-right">IGST</th>
                <th className="py-2 text-right">Total tax</th>
              </tr>
            </thead>
            {renderRows(summary.output, "OUTPUT")}
            <tfoot className="border-t border-slate-300 font-semibold">
              <tr>
                <td className="py-2 pr-4" colSpan={2}>Total</td>
                <td className="py-2 pr-4 text-right font-mono">{summary.outputTotals.taxable.toFixed(2)}</td>
                <td className="py-2 pr-4 text-right font-mono">{summary.outputTotals.cgst.toFixed(2)}</td>
                <td className="py-2 pr-4 text-right font-mono">{summary.outputTotals.sgst.toFixed(2)}</td>
                <td className="py-2 pr-4 text-right font-mono">{summary.outputTotals.igst.toFixed(2)}</td>
                <td className="py-2 text-right font-mono">{summary.outputTotals.totalTax.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Input tax (GST purchases)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Month</th>
                <th className="py-2 pr-4 text-right">Rate</th>
                <th className="py-2 pr-4 text-right">Taxable</th>
                <th className="py-2 pr-4 text-right">CGST</th>
                <th className="py-2 pr-4 text-right">SGST</th>
                <th className="py-2 pr-4 text-right">IGST</th>
                <th className="py-2 text-right">Total tax</th>
              </tr>
            </thead>
            {renderRows(summary.input, "INPUT")}
            <tfoot className="border-t border-slate-300 font-semibold">
              <tr>
                <td className="py-2 pr-4" colSpan={2}>Total</td>
                <td className="py-2 pr-4 text-right font-mono">{summary.inputTotals.taxable.toFixed(2)}</td>
                <td className="py-2 pr-4 text-right font-mono">{summary.inputTotals.cgst.toFixed(2)}</td>
                <td className="py-2 pr-4 text-right font-mono">{summary.inputTotals.sgst.toFixed(2)}</td>
                <td className="py-2 pr-4 text-right font-mono">{summary.inputTotals.igst.toFixed(2)}</td>
                <td className="py-2 text-right font-mono">{summary.inputTotals.totalTax.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Non-GST bills</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Kind</th>
                <th className="py-2 pr-4">Number</th>
                <th className="py-2 pr-4">Party</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {summary.nonGstBills.length === 0 ? (
                <tr><td colSpan={5} className="py-4 text-slate-500">No non-GST bills in this period.</td></tr>
              ) : summary.nonGstBills.map((bill, index) => (
                <tr key={`${bill.kind}-${bill.number}-${index}`} className="border-b border-slate-100">
                  <td className="py-2 pr-4 whitespace-nowrap">{formatDateOnly(bill.date)}</td>
                  <td className="py-2 pr-4">{bill.kind === "SALE" ? "Sale" : "Purchase"}</td>
                  <td className="py-2 pr-4">{bill.number}</td>
                  <td className="py-2 pr-4">{bill.partyName}</td>
                  <td className="py-2 text-right font-mono">{bill.grandTotal.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

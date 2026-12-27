import Link from "next/link";
import { requireSession } from "@/lib/session";
import { financialYearStartDate, formatDateOnly, parseDateOnly, todayDateOnly } from "@/lib/dates";
import { loadGstSummary } from "@/lib/reports";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CardHead, Card, StatCard } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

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
        <tr><td colSpan={7} className="text-muted-foreground">No GST {kind === "OUTPUT" ? "sales" : "purchases"} in this period.</td></tr>
      ) : rows.map((row) => (
        <tr key={`${kind}-${row.month}-${row.ratePercent.toFixed(2)}`} className="border-b border-border">
          <td className="text-[0.75rem] whitespace-nowrap">{row.month}</td>
          <td className="right font-mono">{row.ratePercent.toFixed(0)}%</td>
          <td className="right font-mono">{row.taxable.toFixed(2)}</td>
          <td className="right font-mono">{row.cgst.toFixed(2)}</td>
          <td className="right font-mono">{row.sgst.toFixed(2)}</td>
          <td className="right font-mono">{row.igst.toFixed(2)}</td>
          <td className="right font-mono font-medium">{row.totalTax.toFixed(2)}</td>
        </tr>
      ))}
    </tbody>
  );

  return (
    <main className="page">
      <SectionHead
        kicker="Reports"
        title="GST summary"
        desc="Output and input tax by month and rate, with non-GST bills listed separately."
        actions={
          <Link
            href={`/api/reports/gst-summary?from=${formatDateOnly(from)}&to=${formatDateOnly(to)}`}
            className="btn-base btn-secondary"
          >
            Export CSV
          </Link>
        }
      />

      <Card>
        <form method="get" action="/reports/gst-summary" className="flex flex-wrap items-end gap-3">
          <Input label="From" name="from" type="date" defaultValue={formatDateOnly(from)} />
          <Input label="To" name="to" type="date" defaultValue={formatDateOnly(to)} />
          <Button variant="primary" type="submit">Show</Button>
        </form>
      </Card>

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Output tax" value={summary.outputTotals.totalTax.toFixed(2)} />
        <StatCard label="Input tax" value={summary.inputTotals.totalTax.toFixed(2)} />
        <StatCard label="Output minus input" value={summary.netTax.toFixed(2)}>
          <span className={`text-xs font-semibold ${summary.netTax.isNegative() ? "text-danger" : "text-success"}`}>
            {summary.netTax.toFixed(2)}
          </span>
        </StatCard>
      </section>

      <section className="section">
        <CardHead title="Output tax (GST sales)" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Month</th>
                <th className="right">Rate</th>
                <th className="right">Taxable</th>
                <th className="right">CGST</th>
                <th className="right">SGST</th>
                <th className="right">IGST</th>
                <th className="right">Total tax</th>
              </tr>
            </thead>
            {renderRows(summary.output, "OUTPUT")}
            <tfoot className="border-t border-border font-semibold">
              <tr>
                <td className="right" colSpan={2}>Total</td>
                <td className="right font-mono">{summary.outputTotals.taxable.toFixed(2)}</td>
                <td className="right font-mono">{summary.outputTotals.cgst.toFixed(2)}</td>
                <td className="right font-mono">{summary.outputTotals.sgst.toFixed(2)}</td>
                <td className="right font-mono">{summary.outputTotals.igst.toFixed(2)}</td>
                <td className="right font-mono">{summary.outputTotals.totalTax.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="section">
        <CardHead title="Input tax (GST purchases)" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Month</th>
                <th className="right">Rate</th>
                <th className="right">Taxable</th>
                <th className="right">CGST</th>
                <th className="right">SGST</th>
                <th className="right">IGST</th>
                <th className="right">Total tax</th>
              </tr>
            </thead>
            {renderRows(summary.input, "INPUT")}
            <tfoot className="border-t border-border font-semibold">
              <tr>
                <td className="right" colSpan={2}>Total</td>
                <td className="right font-mono">{summary.inputTotals.taxable.toFixed(2)}</td>
                <td className="right font-mono">{summary.inputTotals.cgst.toFixed(2)}</td>
                <td className="right font-mono">{summary.inputTotals.sgst.toFixed(2)}</td>
                <td className="right font-mono">{summary.inputTotals.igst.toFixed(2)}</td>
                <td className="right font-mono">{summary.inputTotals.totalTax.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section className="section">
        <CardHead title="Non-GST bills" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th className="right">Date</th>
                <th>Kind</th>
                <th>Number</th>
                <th>Party</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {summary.nonGstBills.length === 0 ? (
                <tr><td colSpan={5} className="text-muted-foreground">No non-GST bills in this period.</td></tr>
              ) : summary.nonGstBills.map((bill, index) => (
                <tr key={`${bill.kind}-${bill.number}-${index}`} className="border-b border-border">
                  <td className="right text-[0.75rem] whitespace-nowrap">{formatDateOnly(bill.date)}</td>
                  <td>{bill.kind === "SALE" ? "Sale" : "Purchase"}</td>
                  <td>{bill.number}</td>
                  <td>{bill.partyName}</td>
                  <td className="right font-mono">{bill.grandTotal.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

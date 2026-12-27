import Link from "next/link";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, labourPeriodFor, parseDateOnly, todayDateOnly } from "@/lib/dates";
import { payableAmount, recentLabourPeriods } from "@/lib/labour-logic";
import { PayForm } from "./pay-form";
import { LabourRowAction } from "./row-action";
import { Card, CardHead } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

function decimalOf(value: unknown): Decimal {
  return new Decimal(value === null || value === undefined ? 0 : String(value));
}

export default async function LabourPage({
  searchParams
}: {
  searchParams: Promise<{ worker?: string; period?: string; status?: string }>;
}) {
  await requireSession();
  const params = await searchParams;
  const showDeleted = params.status === "deleted";
  const workers = await prisma.worker.findMany({ orderBy: { name: "asc" } });
  const selectedWorker = workers.find((worker) => worker.id === params.worker) ?? workers[0];

  const today = todayDateOnly();
  const periods = recentLabourPeriods(today, 12);
  let selectedPeriod = labourPeriodFor(today);
  if (params.period) {
    try {
      const period = labourPeriodFor(parseDateOnly(params.period));
      selectedPeriod = period;
      if (!periods.some((entry) => entry.start.getTime() === period.start.getTime())) periods.push(period);
    } catch {
      // Keep the current period when the query value is invalid.
    }
  }
  periods.sort((a, b) => b.start.getTime() - a.start.getTime());

  if (!selectedWorker) {
    return (
      <main className="page">
        <SectionHead title="Labour payments" desc="Manage labour payments to workers.">
          <Link href="/workers" className="rounded-lg border border-primary bg-primary text-white px-4 py-2 text-sm font-medium">Add a worker</Link>
        </SectionHead>
        <p className="mt-4 text-sm text-muted-foreground">
          No workers yet. <Link href="/workers" className="underline hover:text-primary">Go to workers</Link>
        </p>
      </main>
    );
  }

  const oldest = periods[periods.length - 1];
  const newest = periods[0];
  const [batches, paymentRows] = await Promise.all([
    prisma.productionBatch.findMany({
      where: { workerId: selectedWorker.id, deletedAt: null, date: { gte: oldest.start, lte: newest.end } },
      select: { date: true, labourCost: true }
    }),
    prisma.labourPayment.findMany({
      where: {
        workerId: selectedWorker.id,
        deletedAt: showDeleted ? { not: null } : null
      },
      orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
      take: 50
    })
  ]);
  const allPayments = await prisma.labourPayment.findMany({
    where: { workerId: selectedWorker.id, deletedAt: null },
    select: { periodStart: true, amount: true }
  });

  const earnedByPeriod = new Map<number, Decimal>();
  for (const batch of batches) {
    const key = labourPeriodFor(batch.date).start.getTime();
    earnedByPeriod.set(key, (earnedByPeriod.get(key) ?? new Decimal(0)).plus(decimalOf(batch.labourCost)));
  }
  const paidByPeriod = new Map<number, Decimal>();
  for (const payment of allPayments) {
    const key = payment.periodStart.getTime();
    paidByPeriod.set(key, (paidByPeriod.get(key) ?? new Decimal(0)).plus(decimalOf(payment.amount)));
  }

  const selectedEarned = earnedByPeriod.get(selectedPeriod.start.getTime()) ?? new Decimal(0);
  const selectedPaid = paidByPeriod.get(selectedPeriod.start.getTime()) ?? new Decimal(0);
  const selectedDue = selectedEarned.minus(selectedPaid);
  const maxPayable = payableAmount(selectedDue);

  return (
    <main className="page">
      <SectionHead
        kicker="Operations"
        title="Labour payments"
        desc="Track labour earned and paid per worker per period."
      />

      <section className="section">
        <CardHead title="Select worker and period" />
        <form method="get" action="/labour" className="flex flex-wrap items-end gap-3 mb-4">
          <Select label="Worker" name="worker" defaultValue={selectedWorker.id}>
            {workers.map((worker) => (
              <option key={worker.id} value={worker.id}>{worker.name}{worker.isActive ? "" : " (archived)"}</option>
            ))}
          </Select>
          <Button variant="primary" type="submit" size="sm">Show</Button>
        </form>
      </section>

      <section className="section">
        <CardHead title={`Periods for ${selectedWorker.name}`} />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Period</th>
                <th className="right">Earned</th>
                <th className="right">Paid</th>
                <th className="right">Due</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {periods.map((period) => {
                const earned = earnedByPeriod.get(period.start.getTime()) ?? new Decimal(0);
                const paid = paidByPeriod.get(period.start.getTime()) ?? new Decimal(0);
                const due = earned.minus(paid);
                const isSelected = period.start.getTime() === selectedPeriod.start.getTime();
                return (
                  <tr key={period.start.toISOString()} className={`border-b border-border ${isSelected ? "bg-secondary" : ""}`}>
                    <td>{formatDateOnly(period.start)} to {formatDateOnly(period.end)}</td>
                    <td className="right font-mono">{earned.toFixed(2)}</td>
                    <td className="right font-mono">{paid.toFixed(2)}</td>
                    <td className={`right font-mono ${due.isNegative() ? "text-danger" : ""}`}>{due.toFixed(2)}</td>
                    <td>
                      {isSelected ? (
                        <span className="text-xs font-medium text-muted-foreground">Selected</span>
                      ) : (
                        <Link href={`/labour?worker=${selectedWorker.id}&period=${formatDateOnly(period.start)}`} className="text-xs underline hover:text-primary">Select</Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <CardHead title={`${formatDateOnly(selectedPeriod.start)} to ${formatDateOnly(selectedPeriod.end)}`} />
        <dl className="mt-3 grid max-w-md gap-2">
          <div className="flex justify-between border-b border-border pb-1">
            <dt className="text-xs text-muted-foreground">Earned</dt>
            <dd className="font-mono">{selectedEarned.toFixed(2)}</dd>
          </div>
          <div className="flex justify-between border-b border-border pb-1">
            <dt className="text-xs text-muted-foreground">Paid</dt>
            <dd className="font-mono">{selectedPaid.toFixed(2)}</dd>
          </div>
          <div className="flex justify-between pt-1 font-semibold">
            <dt className="text-xs text-muted-foreground">Due</dt>
            <dd className={`font-mono ${selectedDue.isNegative() ? "text-danger" : ""}`}>{selectedDue.toFixed(2)}</dd>
          </div>
        </dl>
        {selectedDue.isNegative() && (
          <p className="mt-2 text-sm text-danger">This period is overpaid. The negative due stays in this period.</p>
        )}
        <div className="mt-4">
          <PayForm
            workerId={selectedWorker.id}
            periodStart={formatDateOnly(selectedPeriod.start)}
            periodEnd={formatDateOnly(selectedPeriod.end)}
            due={maxPayable.toFixed(2)}
          />
        </div>
      </section>

      <section className="section">
        <div className="flex items-center justify-between">
          <CardHead title={showDeleted ? "Deleted labour payments" : "Labour payments"} />
          <form method="get" action="/labour" className="flex items-end gap-2">
            <input type="hidden" name="worker" value={selectedWorker.id} />
            <input type="hidden" name="period" value={formatDateOnly(selectedPeriod.start)} />
            <Select label="" name="status" defaultValue={showDeleted ? "deleted" : "active"}>
              <option value="active">Active</option>
              <option value="deleted">Deleted</option>
            </Select>
            <Button variant="secondary" type="submit" size="sm">Show</Button>
          </form>
        </div>
        <div className="mt-3 table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Period</th>
                <th className="right">Amount</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {paymentRows.length === 0 ? (
                <tr><td colSpan={3} className="text-muted-foreground">No labour payments found.</td></tr>
              ) : paymentRows.map((payment) => (
                <tr key={payment.id} className="border-b border-border">
                  <td>{formatDateOnly(payment.periodStart)} to {formatDateOnly(payment.periodEnd)}</td>
                  <td className="right font-mono">{payment.amount.toFixed(2)}</td>
                  <td>
                    <LabourRowAction id={payment.id} deleted={Boolean(payment.deletedAt)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

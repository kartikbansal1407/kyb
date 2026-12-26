import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { PaymentForm } from "../payment-form";
import { Card, CardHead } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function NewPaymentPage() {
  await requireSession();
  const parties = await prisma.party.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true, type: true }
  });

  return (
    <main className="page">
      <div className="section-head">
        <div>
          <p className="small">PAYMENTS</p>
          <h1>New payment</h1>
        </div>
      </div>

      <section className="section">
        <CardHead title="New payment" desc="Record money coming in or going out for a party." />
        <PaymentForm parties={parties} today={formatDateOnly(todayDateOnly())} />
      </section>
    </main>
  );
}

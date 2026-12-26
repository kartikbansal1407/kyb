import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { PaymentForm } from "../payment-form";
import { CardHead, Card } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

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
      <SectionHead title="New payment" desc="Record money coming in or going out for a party.">
        <Link href="/payments" className="text-sm text-muted-foreground underline hover:text-primary">Back to payments</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="New payment" />
        <PaymentForm parties={parties} today={formatDateOnly(todayDateOnly())} />
      </section>
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { PaymentForm } from "../payment-form";
import { CardHead, Card } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

export default async function EditPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();

  const [payment, parties] = await Promise.all([
    prisma.payment.findUnique({ where: { id } }),
    prisma.party.findMany({ orderBy: [{ name: "asc" }], select: { id: true, name: true, type: true } })
  ]);
  if (!payment || payment.deletedAt) notFound();

  return (
    <main className="page">
      <SectionHead title="Edit payment" desc="Change the amount, date or bucket as needed.">
        <Link href="/payments" className="text-sm text-muted-foreground underline hover:text-primary">Back to payments</Link>
      </SectionHead>

      <Card>
        <CardHead title="Edit payment" />
        <PaymentForm
          parties={parties}
          today={formatDateOnly(todayDateOnly())}
          initial={{
            id: payment.id,
            partyId: payment.partyId,
            date: formatDateOnly(payment.date),
            amount: payment.amount.toFixed(2),
            direction: payment.direction,
            bucket: payment.bucket,
            isRefund: payment.isRefund,
            note: payment.note ?? ""
          }}
        />
      </Card>
    </main>
  );
}

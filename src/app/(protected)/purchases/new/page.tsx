import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { PurchaseForm } from "../purchase-form";
import { Card, CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

export default async function NewPurchasePage() {
  await requireSession();
  const [settings, suppliers, materials] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.party.findMany({
      where: { type: "SUPPLIER", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, state: true }
    }),
    prisma.rawMaterial.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, unit: true }
    })
  ]);

  return (
    <main className="page">
      <SectionHead title="New purchase" desc="Enter the supplier, bill number, items and GST. The grand total updates live.">
        <Link href="/purchases" className="text-sm text-muted-foreground underline hover:text-primary">Back to purchases</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="New purchase" />
        <PurchaseForm
          suppliers={suppliers}
          materials={materials}
          businessState={settings?.state ?? ""}
          today={formatDateOnly(todayDateOnly())}
        />
      </section>
    </main>
  );
}

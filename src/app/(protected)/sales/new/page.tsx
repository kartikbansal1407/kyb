import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { currentStock } from "@/lib/stock";
import { SaleForm } from "../sale-form";
import { CardHead } from "@/components/ui/card";
import { SectionHead } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function NewSalePage() {
  await requireSession();
  const [settings, customers, products] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.party.findMany({
      where: { type: "CUSTOMER", isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, state: true }
    }),
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ name: "asc" }, { color: "asc" }],
      select: { id: true, name: true, color: true, sellingPrice: true, gstRate: true }
    })
  ]);

  const stock = await prisma.$transaction((tx) =>
    currentStock(tx, products.map((product) => ({ productId: product.id, change: new Decimal(0) })))
  );

  const stockMap = Object.fromEntries(
    products.map((product) => [product.id, (stock.get(`product:${product.id}`) ?? new Decimal(0)).toString()])
  );

  return (
    <main className="page">
      <SectionHead title="New sale" desc="Enter the customer, items and GST details. The grand total updates live.">
        <Link href="/sales" className="text-sm text-muted-foreground underline hover:text-primary">Back to sales</Link>
      </SectionHead>

      <section className="section">
        <CardHead title="New sale" />
        <SaleForm
          customers={customers}
          products={products.map((product) => ({
            id: product.id,
            name: product.name,
            color: product.color,
            sellingPrice: product.sellingPrice.toFixed(2),
            gstRate: product.gstRate
          }))}
          stock={stockMap}
          businessState={settings?.state ?? ""}
          today={formatDateOnly(todayDateOnly())}
        />
      </section>
    </main>
  );
}

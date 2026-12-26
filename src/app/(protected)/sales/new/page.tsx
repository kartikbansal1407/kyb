import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { currentStock } from "@/lib/stock";
import { SaleForm } from "../sale-form";
import { Card, CardHead } from "@/components/ui/card";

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
      <div className="section-head">
        <div>
          <p className="small">SALES</p>
          <h1>New sale</h1>
        </div>
      </div>

      <section className="section">
        <CardHead title="New sale" desc="Enter the customer, items and GST details. The grand total updates live." />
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

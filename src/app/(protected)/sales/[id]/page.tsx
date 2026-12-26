import Link from "next/link";
import { notFound } from "next/navigation";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { formatDateOnly, todayDateOnly } from "@/lib/dates";
import { currentStock } from "@/lib/stock";
import { SaleForm } from "../sale-form";
import { Card, CardHead } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditSalePage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();

  const [settings, sale, customers, products] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    prisma.sale.findUnique({ where: { id }, include: { items: true } }),
    prisma.party.findMany({
      where: { type: "CUSTOMER" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, state: true }
    }),
    prisma.product.findMany({
      orderBy: [{ name: "asc" }, { color: "asc" }],
      select: { id: true, name: true, color: true, sellingPrice: true, gstRate: true }
    })
  ]);
  if (!sale || sale.deletedAt) notFound();

  const stock = await prisma.$transaction((tx) =>
    currentStock(tx, products.map((product) => ({ productId: product.id, change: new Decimal(0) })))
  );
  const stockMap = Object.fromEntries(
    products.map((product) => [product.id, (stock.get(`product:${product.id}`) ?? new Decimal(0)).toString()])
  );
  if (!sale || sale.deletedAt) notFound();

  return (
    <main className="page">
      <div className="section-head">
        <div>
          <Link href="/sales" className="text-sm text-slate-600 underline">Back to sales</Link>
        </div>
      </div>
      <h1>Edit sale {sale.invoiceNo}</h1>
      <p className="mt-1 small text-slate-600">The invoice number and financial year stay unchanged when a sale is edited.</p>
      <section className="section">
        <CardHead title="Edit sale" />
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
          initial={{
            id: sale.id,
            partyId: sale.partyId,
            date: formatDateOnly(sale.date),
            placeOfSupplyState: sale.placeOfSupplyState,
            isGst: sale.isGst,
            pricesIncludeGst: sale.pricesIncludeGst,
            items: sale.items.map((item) => ({
              productId: item.productId,
              qty: item.qty.toString(),
              price: item.price.toFixed(2),
              weight: item.weight ? item.weight.toString() : "",
              gstRate: item.gstRate
            }))
          }}
        />
      </section>
    </main>
  );
}

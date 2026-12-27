import Link from "next/link";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { currentStock } from "@/lib/stock";
import { formatDateOnly, labourPeriodFor, monthRangeFor, todayDateOnly } from "@/lib/dates";
import { partyDue } from "@/lib/dashboard-logic";
import { Card, CardHead, StatCard } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

function money(value: Decimal): string {
  return value.toFixed(2);
}

function decimalOf(value: unknown): Decimal {
  return new Decimal(value === null || value === undefined ? 0 : String(value));
}

function dueColor(value: Decimal) {
  return value.isNegative() ? "text-danger" : "text-success";
}

export default async function DashboardPage() {
  await requireSession();
  const now = new Date();
  const today = todayDateOnly(now);
  const month = monthRangeFor(now);
  const period = labourPeriodFor(today);
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric"
  }).format(now);

  const [
    allMaterials,
    allProducts,
    monthSalesTotal,
    monthSalesGst,
    monthSalesNonGst,
    monthPurchaseSums,
    parties,
    salesBillSums,
    purchaseBillSums,
    paymentSums,
    batchLabour,
    labourPaid,
    recentSales,
    recentPurchases,
    recentBatches
  ] = await Promise.all([
    prisma.rawMaterial.findMany({ orderBy: { name: "asc" } }),
    prisma.product.findMany({ orderBy: [{ name: "asc" }, { color: "asc" }] }),
    prisma.sale.aggregate({
      where: { deletedAt: null, date: { gte: month.start, lt: month.endExclusive } },
      _sum: { grandTotal: true }
    }),
    prisma.sale.aggregate({
      where: { deletedAt: null, isGst: true, date: { gte: month.start, lt: month.endExclusive } },
      _sum: { grandTotal: true }
    }),
    prisma.sale.aggregate({
      where: { deletedAt: null, isGst: false, date: { gte: month.start, lt: month.endExclusive } },
      _sum: { grandTotal: true }
    }),
    prisma.purchaseItem.groupBy({
      by: ["materialId"],
      where: { purchase: { deletedAt: null, date: { gte: month.start, lt: month.endExclusive } } },
      _sum: { quantity: true }
    }),
    prisma.party.findMany(),
    prisma.sale.groupBy({
      by: ["partyId", "isGst"],
      where: { deletedAt: null },
      _sum: { grandTotal: true }
    }),
    prisma.purchase.groupBy({
      by: ["partyId", "isGst"],
      where: { deletedAt: null },
      _sum: { grandTotal: true }
    }),
    prisma.payment.groupBy({
      by: ["partyId", "bucket", "direction"],
      where: { deletedAt: null },
      _sum: { amount: true }
    }),
    prisma.productionBatch.aggregate({
      where: { deletedAt: null, date: { gte: period.start, lte: period.end } },
      _sum: { labourCost: true }
    }),
    prisma.labourPayment.aggregate({
      where: { deletedAt: null, periodStart: period.start, periodEnd: period.end },
      _sum: { amount: true }
    }),
    prisma.sale.findMany({
      where: { deletedAt: null },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 5,
      include: { party: true }
    }),
    prisma.purchase.findMany({
      where: { deletedAt: null },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 5,
      include: { party: true }
    }),
    prisma.productionBatch.findMany({
      where: { deletedAt: null },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 5,
      include: { product: true, worker: true }
    })
  ]);

  const materials = allMaterials.filter((material) => material.isActive);
  const products = allProducts.filter((product) => product.isActive);

  const stock = await prisma.$transaction((tx) =>
    currentStock(tx, [
      ...materials.map((material) => ({ materialId: material.id, change: new Decimal(0) })),
      ...products.map((product) => ({ productId: product.id, change: new Decimal(0) }))
    ])
  );

  const materialRows = materials.map((material) => ({
    material,
    quantity: stock.get(`material:${material.id}`) ?? new Decimal(0)
  }));
  const productRows = products.map((product) => ({
    product,
    quantity: stock.get(`product:${product.id}`) ?? new Decimal(0)
  }));

  const monthPurchaseByMaterial = new Map<string, Decimal>();
  for (const row of monthPurchaseSums) {
    monthPurchaseByMaterial.set(row.materialId, decimalOf(row._sum.quantity));
  }
  const monthPurchases = allMaterials
    .filter((material) => (monthPurchaseByMaterial.get(material.id) ?? new Decimal(0)).gt(0))
    .map((material) => ({
      material,
      quantity: monthPurchaseByMaterial.get(material.id) ?? new Decimal(0)
    }));

  const salesByParty = new Map<string, { gst: Decimal; nonGst: Decimal }>();
  for (const row of salesBillSums) {
    const existing = salesByParty.get(row.partyId) ?? { gst: new Decimal(0), nonGst: new Decimal(0) };
    const amount = decimalOf(row._sum.grandTotal);
    salesByParty.set(row.partyId, {
      gst: row.isGst ? existing.gst.plus(amount) : existing.gst,
      nonGst: row.isGst ? existing.nonGst : existing.nonGst.plus(amount)
    });
  }
  const purchasesByParty = new Map<string, { gst: Decimal; nonGst: Decimal }>();
  for (const row of purchaseBillSums) {
    const existing = purchasesByParty.get(row.partyId) ?? { gst: new Decimal(0), nonGst: new Decimal(0) };
    const amount = decimalOf(row._sum.grandTotal);
    purchasesByParty.set(row.partyId, {
      gst: row.isGst ? existing.gst.plus(amount) : existing.gst,
      nonGst: row.isGst ? existing.nonGst : existing.nonGst.plus(amount)
    });
  }
  const paymentsByParty = new Map<string, Array<{ amount: Decimal; bucket: "GST" | "NON_GST"; direction: "IN" | "OUT" }>>();
  for (const row of paymentSums) {
    const list = paymentsByParty.get(row.partyId) ?? [];
    list.push({
      amount: decimalOf(row._sum.amount),
      bucket: row.bucket,
      direction: row.direction
    });
    paymentsByParty.set(row.partyId, list);
  }

  const customerDues = { gst: new Decimal(0), nonGst: new Decimal(0) };
  const supplierDues = { gst: new Decimal(0), nonGst: new Decimal(0) };
  for (const party of parties) {
    const bills = party.type === "CUSTOMER"
      ? salesByParty.get(party.id) ?? { gst: new Decimal(0), nonGst: new Decimal(0) }
      : purchasesByParty.get(party.id) ?? { gst: new Decimal(0), nonGst: new Decimal(0) };
    const due = partyDue({
      type: party.type,
      openingGst: party.openingBalanceGst,
      openingNonGst: party.openingBalanceNonGst,
      openingSide: party.openingBalanceSide,
      bills,
      payments: paymentsByParty.get(party.id) ?? []
    });
    const target = party.type === "CUSTOMER" ? customerDues : supplierDues;
    target.gst = target.gst.plus(due.gst);
    target.nonGst = target.nonGst.plus(due.nonGst);
  }
  const customerTotal = customerDues.gst.plus(customerDues.nonGst);
  const supplierTotal = supplierDues.gst.plus(supplierDues.nonGst);

  const monthSales = decimalOf(monthSalesTotal._sum.grandTotal);
  const monthSalesGstValue = decimalOf(monthSalesGst._sum.grandTotal);
  const monthSalesNonGstValue = decimalOf(monthSalesNonGst._sum.grandTotal);
  const labourDue = decimalOf(batchLabour._sum.labourCost).minus(decimalOf(labourPaid._sum.amount));

  const recentEntries = [
    ...recentSales.map((s) => ({ label: `Sale ${s.invoiceNo}`, time: s.createdAt, href: `/sales/${s.id}/invoice` })),
    ...recentPurchases.map((p) => ({ label: `Purchase ${p.supplierBillNo ?? p.id.slice(0, 8)}`, time: p.createdAt, href: `/purchases/${p.id}` })),
    ...recentBatches.map((b) => ({ label: `Production ${b.product.name}`, time: b.createdAt, href: `/production/${b.id}` }))
  ]
    .sort((a, b) => b.time.getTime() - a.time.getTime())
    .slice(0, 5);

  return (
    <main className="page">
      <SectionHead
        kicker="Overview"
        title="Dashboard"
        desc={`Key metrics for ${monthLabel}`}
        actions={
          <Link href="/sales/new" className="btn-base btn-primary">
            + New sale
          </Link>
        }
      />

      <section aria-label="Quick actions" className="flex flex-wrap items-center gap-2">
        <Link href="/products?add=1" className="btn-base btn-secondary btn-sm">+ Add product</Link>
        <Link href="/raw-materials?add=1" className="btn-base btn-secondary btn-sm">+ Add material</Link>
        <Link href="/adjustments" className="btn-base btn-secondary btn-sm">Update stock</Link>
        <Link href="/production/new" className="btn-base btn-secondary btn-sm">+ Log production</Link>
        <Link href="/purchases/new" className="btn-base btn-secondary btn-sm">+ New purchase</Link>
        <Link href="/payments/new" className="btn-base btn-secondary btn-sm">+ Record payment</Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Sales this month" value={`₹${money(monthSales)}`}>
          <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold">
            <span className="text-success">GST ₹{money(monthSalesGstValue)}</span>
            <span className="text-muted-foreground">Non-GST ₹{money(monthSalesNonGstValue)}</span>
          </div>
        </StatCard>
        <StatCard label="Customers owe you" value={`₹${money(customerTotal)}`}>
          <span className={`font-semibold ${dueColor(customerTotal)}`}>
            {customerTotal.isNegative() ? "Credit balance" : "Outstanding"}
          </span>
        </StatCard>
        <StatCard label="You owe suppliers" value={`₹${money(supplierTotal)}`}>
          <span className={`font-semibold ${dueColor(supplierTotal)}`}>
            {supplierTotal.isNegative() ? "Credit balance" : "Outstanding"}
          </span>
        </StatCard>
        <StatCard label="Labour due now" value={`₹${money(labourDue)}`}>
          <span className="text-xs font-semibold text-muted-foreground">
            {formatDateOnly(period.start)} to {formatDateOnly(period.end)}
          </span>
        </StatCard>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card elevated>
          <CardHead
            title="Products in stock"
            desc={productRows.length === 0 ? "No active products yet." : undefined}
            actions={<Link href="/products" className="text-xs font-semibold text-primary hover:underline">View all</Link>}
          />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="right">Pieces</th>
                </tr>
              </thead>
              <tbody>
                {productRows.length === 0 ? (
                  <tr><td colSpan={2} className="text-muted-foreground">No active products.</td></tr>
                ) : productRows.map(({ product, quantity }) => (
                  <tr key={product.id}>
                    <td>
                      <Link href={`/products/${product.id}`} className="hover:underline">{product.name}</Link>
                    </td>
                    <td className={`num ${quantity.isZero() ? "text-danger" : ""}`}>{quantity.toString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="elevated">
          <CardHead title="Raw materials in stock" desc={materialRows.length === 0 ? "No active materials yet." : undefined} />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Material</th>
                  <th className="right">In stock</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                {materialRows.length === 0 ? (
                  <tr><td colSpan={3} className="text-muted-foreground">No active materials.</td></tr>
                ) : materialRows.map(({ material, quantity }) => (
                  <tr key={material.id}>
                    <td>{material.name}</td>
                    <td className={`num ${quantity.isZero() ? "text-danger" : ""}`}>{quantity.toString()}</td>
                    <td>{material.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      {monthPurchases.length > 0 && (
        <section className="section">
          <CardHead title="Purchases this month" />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Material</th>
                  <th className="right">Quantity</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                {monthPurchases.map(({ material, quantity }) => (
                  <tr key={material.id}>
                    <td>{material.name}</td>
                    <td className="num">{quantity.toString()}</td>
                    <td>{material.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="section">
        <CardHead title="Recent entries" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Entry</th>
                <th className="right">Time</th>
              </tr>
            </thead>
            <tbody>
              {recentEntries.length === 0 ? (
                <tr><td colSpan={2} className="text-muted-foreground">No entries yet.</td></tr>
              ) : recentEntries.map((entry) => (
                <tr key={`${entry.label}-${entry.time.getTime()}`}>
                  <td><Link href={entry.href} className="hover:underline">{entry.label}</Link></td>
                  <td className="num text-[0.75rem] text-muted-foreground">{formatDateOnly(entry.time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

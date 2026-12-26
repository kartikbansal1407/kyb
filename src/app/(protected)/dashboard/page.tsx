import Link from "next/link";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { currentStock } from "@/lib/stock";
import { formatDateOnly, labourPeriodFor, monthRangeFor, todayDateOnly } from "@/lib/dates";
import { partyDue } from "@/lib/dashboard-logic";
import { Card, CardHead } from "@/components/ui/card";

export const dynamic = "force-dynamic";

function money(value: Decimal): string {
  return value.toFixed(2);
}

function decimalOf(value: unknown): Decimal {
  return new Decimal(value === null || value === undefined ? 0 : String(value));
}

function dueColor(value: Decimal) {
  return value.isNegative() ? "text-red-700" : "text-green-700";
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
      <div className="section-head">
        <div>
          <p className="small">OVERVIEW</p>
          <h1>Dashboard</h1>
        </div>
        <Link href="/sales/new" className="rounded border border-blue-900 bg-blue-900 text-white px-4 py-2 text-sm font-medium">+ New sale</Link>
      </div>

      <section className="grid gap-3 sm:grid-cols-4">
        <div className="card">
          <p className="small">Sales — {monthLabel}</p>
          <p className="mt-1">₹{money(monthSales)}</p>
          <dl className="mt-2 grid gap-1">
            <div className="flex justify-between"><dt className="small">GST</dt><dd className="font-mono small">₹{money(monthSalesGstValue)}</dd></div>
            <div className="flex justify-between"><dt className="small">Non-GST</dt><dd className="font-mono small">₹{money(monthSalesNonGstValue)}</dd></div>
          </dl>
        </div>
        <div className="card">
          <p className="small">Customers owe you</p>
          <p className={`mt-1 ${dueColor(customerTotal)}`}>₹{money(customerTotal)}</p>
        </div>
        <div className="card">
          <p className="small">You owe suppliers</p>
          <p className={`mt-1 ${dueColor(supplierTotal)}`}>₹{money(supplierTotal)}</p>
        </div>
        <div className="card">
          <p className="small">Labour due now</p>
          <p className={`mt-1 ${dueColor(labourDue)}`}>₹{money(labourDue)}</p>
          <p className="mt-1 small">{formatDateOnly(period.start)} to {formatDateOnly(period.end)}</p>
        </div>
      </section>

      <section className="section">
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="card">
            <div className="flex items-center justify-between mb-2">
              <h2 className="section-title">Products in stock</h2>
              {productRows.length === 0 ? (
                <p className="small text-slate-600">No products yet.</p>
              ) : null}
            </div>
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
                    <tr><td colSpan={2} className="text-slate-600">No active products.</td></tr>
                  ) : productRows.map(({ product, quantity }) => (
                    <tr key={product.id}>
                      <td>
                        <Link href={`/products/${product.id}`} className="hover:underline">{product.name}</Link>
                      </td>
                      <td className={`num ${quantity.isZero() ? "red" : ""}`}>{quantity.toString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="card">
            <div className="flex items-center justify-between mb-2">
              <h2 className="section-title">Raw materials in stock</h2>
              {materialRows.length === 0 ? (
                <p className="small text-slate-600">No materials yet.</p>
              ) : null}
            </div>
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
                    <tr><td colSpan={3} className="text-slate-600">No active materials.</td></tr>
                  ) : materialRows.map(({ material, quantity }) => (
                    <tr key={material.id}>
                      <td>{material.name}</td>
                      <td className={`num ${quantity.isZero() ? "red" : ""}`}>{quantity.toString()}</td>
                      <td>{material.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <CardHead title="Purchases this month" desc={monthPurchases.length === 0 ? "No purchases this month." : undefined} />
        {monthPurchases.length > 0 && (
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
        )}
      </section>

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
                <tr><td colSpan={2} className="text-slate-600">No entries yet.</td></tr>
              ) : recentEntries.map((entry) => (
                <tr key={`${entry.label}-${entry.time.getTime()}`}>
                  <td><Link href={entry.href} className="hover:underline">{entry.label}</Link></td>
                  <td className="num small">{formatDateOnly(entry.time)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

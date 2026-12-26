import "server-only";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import { gstPercent, type GstRateKey } from "@/lib/money";
import {
  buildPartyLedger,
  monthKey,
  openingReceivable,
  runningStock,
  summarizeGst,
  summarizeWastage,
  type GstSummaryRow
} from "@/lib/report-logic";

export async function loadPartyLedger(partyId: string) {
  const [party, sales, purchases, payments] = await Promise.all([
    prisma.party.findUnique({ where: { id: partyId } }),
    prisma.sale.findMany({
      where: { partyId, deletedAt: null },
      select: { date: true, createdAt: true, invoiceNo: true, grandTotal: true, isGst: true },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }]
    }),
    prisma.purchase.findMany({
      where: { partyId, deletedAt: null },
      select: { date: true, createdAt: true, supplierBillNo: true, grandTotal: true, isGst: true }
    }),
    prisma.payment.findMany({
      where: { partyId, deletedAt: null },
      select: { date: true, createdAt: true, amount: true, direction: true, bucket: true, isRefund: true, note: true }
    })
  ]);
  if (!party) return null;

  const opening = openingReceivable(party.openingBalanceSide, {
    gst: String(party.openingBalanceGst),
    nonGst: String(party.openingBalanceNonGst)
  });

  const entries = [
    ...sales.map((sale) => {
      const total = new Decimal(String(sale.grandTotal));
      return {
        date: sale.date,
        createdAt: sale.createdAt,
        description: `Sale ${sale.invoiceNo}`,
        ref: sale.invoiceNo,
        gstAmount: sale.isGst ? total : new Decimal(0),
        nonGstAmount: sale.isGst ? new Decimal(0) : total
      };
    }),
    ...purchases.map((purchase) => {
      const total = new Decimal(String(purchase.grandTotal)).neg();
      return {
        date: purchase.date,
        createdAt: purchase.createdAt,
        description: purchase.supplierBillNo ? `Purchase ${purchase.supplierBillNo}` : "Purchase",
        ref: purchase.supplierBillNo,
        gstAmount: purchase.isGst ? total : new Decimal(0),
        nonGstAmount: purchase.isGst ? new Decimal(0) : total
      };
    }),
    ...payments.map((payment) => {
      const signed = payment.direction === "IN"
        ? new Decimal(String(payment.amount)).neg()
        : new Decimal(String(payment.amount));
      const label = payment.isRefund
        ? payment.direction === "IN" ? "Refund received" : "Refund paid"
        : payment.direction === "IN" ? "Payment received" : "Payment made";
      return {
        date: payment.date,
        createdAt: payment.createdAt,
        description: payment.note ? `${label} (${payment.note})` : label,
        ref: null,
        gstAmount: payment.bucket === "GST" ? signed : new Decimal(0),
        nonGstAmount: payment.bucket === "GST" ? new Decimal(0) : signed
      };
    })
  ];

  const rows = buildPartyLedger(
    { date: party.openingBalanceDate, gst: opening.gst, nonGst: opening.nonGst },
    entries
  );

  return { party, rows };
}

export interface NonGstBill {
  kind: "SALE" | "PURCHASE";
  date: Date;
  number: string;
  partyName: string;
  grandTotal: Decimal;
}

function totalRows(rows: GstSummaryRow[]) {
  return rows.reduce(
    (acc, row) => ({
      taxable: acc.taxable.plus(row.taxable),
      cgst: acc.cgst.plus(row.cgst),
      sgst: acc.sgst.plus(row.sgst),
      igst: acc.igst.plus(row.igst),
      totalTax: acc.totalTax.plus(row.totalTax)
    }),
    { taxable: new Decimal(0), cgst: new Decimal(0), sgst: new Decimal(0), igst: new Decimal(0), totalTax: new Decimal(0) }
  );
}

export async function loadGstSummary(start: Date, end: Date) {
  const range = { gte: start, lte: end };
  const [saleItems, purchaseItems, nonGstSales, nonGstPurchases] = await Promise.all([
    prisma.saleItem.findMany({
      where: { sale: { isGst: true, deletedAt: null, date: range } },
      select: {
        taxableValue: true,
        cgst: true,
        sgst: true,
        igst: true,
        gstRate: true,
        sale: { select: { date: true } }
      }
    }),
    prisma.purchaseItem.findMany({
      where: { purchase: { isGst: true, deletedAt: null, date: range } },
      select: {
        taxableValue: true,
        cgst: true,
        sgst: true,
        igst: true,
        gstRate: true,
        purchase: { select: { date: true } }
      }
    }),
    prisma.sale.findMany({
      where: { isGst: false, deletedAt: null, date: range },
      select: { date: true, invoiceNo: true, grandTotal: true, party: { select: { name: true } } }
    }),
    prisma.purchase.findMany({
      where: { isGst: false, deletedAt: null, date: range },
      select: { date: true, supplierBillNo: true, grandTotal: true, party: { select: { name: true } } }
    })
  ]);

  const output = summarizeGst(saleItems.map((item) => ({
    month: monthKey(item.sale.date),
    ratePercent: gstPercent(item.gstRate as GstRateKey),
    taxable: String(item.taxableValue),
    cgst: String(item.cgst),
    sgst: String(item.sgst),
    igst: String(item.igst)
  })));
  const input = summarizeGst(purchaseItems.map((item) => ({
    month: monthKey(item.purchase.date),
    ratePercent: gstPercent(item.gstRate as GstRateKey),
    taxable: String(item.taxableValue),
    cgst: String(item.cgst),
    sgst: String(item.sgst),
    igst: String(item.igst)
  })));

  const outputTotals = totalRows(output);
  const inputTotals = totalRows(input);
  const nonGstBills: NonGstBill[] = [
    ...nonGstSales.map((sale) => ({
      kind: "SALE" as const,
      date: sale.date,
      number: sale.invoiceNo,
      partyName: sale.party.name,
      grandTotal: new Decimal(String(sale.grandTotal))
    })),
    ...nonGstPurchases.map((purchase) => ({
      kind: "PURCHASE" as const,
      date: purchase.date,
      number: purchase.supplierBillNo ?? "No bill number",
      partyName: purchase.party.name,
      grandTotal: new Decimal(String(purchase.grandTotal))
    }))
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  return {
    output,
    input,
    outputTotals,
    inputTotals,
    netTax: outputTotals.totalTax.minus(inputTotals.totalTax),
    nonGstBills
  };
}

export async function loadStockHistory(target: "material" | "product", id: string) {
  if (target === "material") {
    const material = await prisma.rawMaterial.findUnique({ where: { id } });
    if (!material) return null;
    const movements = await prisma.stockMovement.findMany({
      where: { materialId: id },
      select: { date: true, createdAt: true, change: true, reason: true, refType: true, refId: true },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }]
    });
    return {
      name: material.name,
      detail: material.unit,
      unit: material.unit,
      rows: runningStock(movements.map((movement) => ({
        date: movement.date,
        createdAt: movement.createdAt,
        change: String(movement.change),
        reason: movement.reason,
        refType: movement.refType,
        refId: movement.refId
      })))
    };
  }

  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) return null;
  const movements = await prisma.stockMovement.findMany({
    where: { productId: id },
    select: { date: true, createdAt: true, change: true, reason: true, refType: true, refId: true },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }]
  });
  return {
    name: product.name,
    detail: `${product.color} / ${product.hsnCode}`,
    unit: "PIECE",
    rows: runningStock(movements.map((movement) => ({
      date: movement.date,
      createdAt: movement.createdAt,
      change: String(movement.change),
      reason: movement.reason,
      refType: movement.refType,
      refId: movement.refId
    })))
  };
}

export async function loadWastage() {
  const rows = await prisma.batchMaterial.findMany({
    where: { batch: { deletedAt: null } },
    select: {
      quantityUsed: true,
      wastage: true,
      material: { select: { id: true, name: true, unit: true } },
      batch: { select: { id: true, date: true, product: { select: { name: true, color: true } } } }
    }
  });

  const summary = summarizeWastage(rows.map((row) => ({
    materialId: row.material.id,
    name: row.material.name,
    unit: row.material.unit,
    used: String(row.quantityUsed),
    wastage: String(row.wastage)
  })));

  const batches = rows
    .map((row) => ({
      batchId: row.batch.id,
      date: row.batch.date,
      product: `${row.batch.product.name} / ${row.batch.product.color}`,
      material: row.material.name,
      unit: row.material.unit,
      used: new Decimal(String(row.quantityUsed)),
      wastage: new Decimal(String(row.wastage))
    }))
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  return { summary, batches };
}

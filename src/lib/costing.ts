import "server-only";
import Decimal from "decimal.js";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { formatDateOnly } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { liveProductCost } from "@/lib/costing-logic";

type Tx = Prisma.TransactionClient;

async function ratesFor(
  tx: Tx,
  asOf?: Date,
  materialIds?: string[]
): Promise<Map<string, Decimal | null>> {
  if (materialIds && materialIds.length === 0) return new Map();
  const dateFilter = asOf ? { date: { lte: asOf } } : {};
  const materialFilter = materialIds ? { materialId: { in: materialIds } } : {};
  const [purchases, openings] = await Promise.all([
    tx.purchaseItem.groupBy({
      by: ["materialId"],
      where: { materialId: materialIds ? { in: materialIds } : undefined, purchase: { deletedAt: null, ...dateFilter } },
      _sum: { quantity: true, taxableValue: true }
    }),
    tx.stockAdjustment.findMany({
      where: {
        reason: "OPENING",
        deletedAt: null,
        unitRate: { not: null },
        ...materialFilter,
        ...dateFilter
      },
      select: { materialId: true, change: true, unitRate: true }
    })
  ]);
  const result = new Map<string, Decimal | null>();
  const totals = new Map<string, { qty: Decimal; value: Decimal }>();
  const prices = await tx.rawMaterial.findMany({
    select: { id: true, price: true },
    ...(materialIds ? { where: { id: { in: materialIds } } } : {})
  });
  const priceMap = new Map(
    prices.map((p) => [p.id, p.price === null ? null : new Decimal(p.price.toString())])
  );
  const allMaterialIds = materialIds ?? [...priceMap.keys()];
  for (const materialId of allMaterialIds) {
    result.set(materialId, priceMap.get(materialId) ?? null);
  }
  for (const row of purchases) {
    totals.set(row.materialId, {
      qty: new Decimal((row._sum.quantity ?? 0).toString()),
      value: new Decimal((row._sum.taxableValue ?? 0).toString())
    });
  }
  for (const opening of openings) {
    if (!opening.materialId || opening.unitRate === null) continue;
    const existing = totals.get(opening.materialId) ?? { qty: new Decimal(0), value: new Decimal(0) };
    const change = new Decimal(opening.change.toString());
    totals.set(opening.materialId, {
      qty: existing.qty.plus(change),
      value: existing.value.plus(change.times(opening.unitRate.toString()))
    });
  }
  for (const [materialId, total] of totals) {
    if (total.qty.gt(0)) result.set(materialId, total.value.div(total.qty));
  }
  return result;
}

export function materialRatesFor(tx: Tx, materialIds: string[]): Promise<Map<string, Decimal | null>> {
  return ratesFor(tx, undefined, materialIds);
}

function rateFor(rates: Map<string, Decimal | null>, materialId: string): Decimal | null {
  return rates.get(materialId) ?? null;
}

function productLiveCost(
  product: {
    sellingPrice: Prisma.Decimal;
    pieceRate: Prisma.Decimal;
    recipe: Array<{
      materialId: string;
      qtyPerPiece: Prisma.Decimal;
      wastagePercent: Prisma.Decimal;
      material: { name: string; unit: string };
    }>;
    miscCosts: Array<{ name: string; amountPerPiece: Prisma.Decimal }>;
  },
  rates: Map<string, Decimal | null>
) {
  return liveProductCost({
    sellingPrice: product.sellingPrice.toString(),
    pieceRate: product.pieceRate.toString(),
    recipe: product.recipe.map((line) => ({
      materialId: line.materialId,
      name: line.material.name,
      unit: line.material.unit,
      qtyPerPiece: line.qtyPerPiece.toString(),
      wastagePercent: line.wastagePercent.toString(),
      rate: rateFor(rates, line.materialId)
    })),
    miscCosts: product.miscCosts.map((line) => ({
      name: line.name,
      amountPerPiece: line.amountPerPiece.toString()
    }))
  });
}

export async function loadCostingOverview() {
  return prisma.$transaction(async (tx) => {
    const [products, rates] = await Promise.all([
      tx.product.findMany({
        where: { isActive: true },
        orderBy: [{ name: "asc" }, { color: "asc" }],
        include: {
          recipe: { include: { material: true }, orderBy: { createdAt: "asc" } },
          miscCosts: { where: { isActive: true }, orderBy: { createdAt: "asc" } }
        }
      }),
      ratesFor(tx)
    ]);
    return products.map((product) => ({
      product,
      live: productLiveCost(product, rates)
    }));
  });
}

export async function loadProductCosting(productId: string) {
  return prisma.$transaction(async (tx) => {
    const [product, rates] = await Promise.all([
      tx.product.findUnique({
        where: { id: productId },
        include: {
          recipe: { include: { material: true }, orderBy: { createdAt: "asc" } },
          miscCosts: { orderBy: [{ isActive: "desc" }, { createdAt: "asc" }] }
        }
      }),
      ratesFor(tx)
    ]);
    if (!product) return null;
    const activeMisc = product.miscCosts.filter((line) => line.isActive);
    const batches = await tx.productionBatch.findMany({
      where: { productId: product.id, deletedAt: null },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 20,
      include: { worker: true }
    });
    return {
      product,
      live: productLiveCost({ ...product, miscCosts: activeMisc }, rates),
      batches
    };
  });
}

export async function loadCostingBatches() {
  const batches = await prisma.productionBatch.findMany({
    where: { deletedAt: null },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 200,
    include: { product: true, worker: true, materials: true, miscCosts: true }
  });
  return batches.map((batch) => ({
    batch,
    margin: round2(new Decimal(batch.product.sellingPrice.toString()).minus(batch.costPerPiece.toString()))
  }));
}

export async function loadOpeningStockCosting() {
  const [products, openings] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ name: "asc" }, { color: "asc" }],
      select: { id: true, name: true, color: true }
    }),
    prisma.stockAdjustment.findMany({
      where: { reason: "OPENING", productId: { not: null }, deletedAt: null },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: { product: true }
    })
  ]);
  return { products, openings };
}

export interface ProductionCostParams {
  from: Date;
  to: Date;
}

export async function loadProductionCostReport({ from, to }: ProductionCostParams) {
  const batches = await prisma.productionBatch.findMany({
    where: { deletedAt: null, date: { gte: from, lte: to } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include: { product: true, worker: true }
  });
  const batchRows = batches.map((batch) => ({
    batch,
    margin: round2(new Decimal(batch.product.sellingPrice.toString()).minus(batch.costPerPiece.toString()))
  }));

  const groups = new Map<string, {
    month: string;
    productId: string;
    productName: string;
    color: string;
    sellingPrice: Decimal;
    pieces: Decimal;
    totalCost: Decimal;
    incomplete: boolean;
  }>();
  for (const batch of batches) {
    const month = formatDateOnly(batch.date).slice(0, 7);
    const key = `${month}:${batch.productId}`;
    const existing = groups.get(key) ?? {
      month,
      productId: batch.productId,
      productName: batch.product.name,
      color: batch.product.color,
      sellingPrice: new Decimal(batch.product.sellingPrice.toString()),
      pieces: new Decimal(0),
      totalCost: new Decimal(0),
      incomplete: false
    };
    existing.pieces = existing.pieces.plus(batch.qtyMade.toString());
    existing.totalCost = existing.totalCost.plus(batch.totalCost.toString());
    existing.incomplete = existing.incomplete || batch.hasMissingRate;
    groups.set(key, existing);
  }
  const monthlyRows = [...groups.values()].map((group) => {
    const averageCost = group.pieces.gt(0) ? round2(group.totalCost.div(group.pieces)) : new Decimal(0);
    return {
      ...group,
      averageCost,
      margin: round2(group.sellingPrice.minus(averageCost))
    };
  }).sort((a, b) => b.month.localeCompare(a.month) || a.productName.localeCompare(b.productName));

  return { batchRows, monthlyRows };
}


export interface CostingOverviewRow {
  product: Awaited<ReturnType<typeof loadCostingOverview>>[number]["product"];
  live: ReturnType<typeof liveProductCost>;
}

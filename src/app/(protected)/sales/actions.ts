"use server";

import Decimal from "decimal.js";
import type { Prisma } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { applyMovements, currentStock, type MovementInput } from "@/lib/stock";
import { StockError } from "@/lib/stock-logic";
import { computeLine, computedRoundOff, grandTotalWithRoundOff, isIntraState, type GstRateKey } from "@/lib/money";
import { dateOnlySchema, decimalSchema, gstRateSchema, uuidSchema } from "@/lib/schemas";
import { financialYearLabel, formatInvoiceNo, parseDateOnly } from "@/lib/dates";
import { logServerError } from "@/lib/logger";

const itemSchema = z.object({
  productId: uuidSchema,
  qty: decimalSchema({ places: 3, max: "1000000", label: "Quantity" }),
  price: decimalSchema({ places: 2, max: "1000000", label: "Price" }),
  weight: z.union([
    z.literal(""),
    decimalSchema({ places: 3, max: "1000000", label: "Weight", allowZero: true })
  ]),
  gstRate: gstRateSchema
}).strict();

const saleSchema = z.object({
  id: uuidSchema.optional(),
  partyId: uuidSchema,
  date: dateOnlySchema,
  isGst: z.boolean(),
  pricesIncludeGst: z.boolean(),
  placeOfSupplyState: z.string().trim().min(1, "Place of supply is required.").max(100),
  items: z.array(itemSchema).min(1, "Add at least one item.").max(200)
}).strict();

const idSchema = z.object({ id: uuidSchema }).strict();

const FLAT_SALE_ROUND_OFF_PATTERN = /^-?\d+(\.\d{1,2})?$/;

interface ActionState {
  error?: string;
  success?: string;
}

interface ComputedSaleItem {
  productId: string;
  qty: Decimal;
  weight: string | null;
  price: Decimal;
  gstRate: GstRateKey;
  taxableValue: Decimal;
  cgst: Decimal;
  sgst: Decimal;
  igst: Decimal;
  lineTotal: Decimal;
}

function parsePayload(formData: FormData): unknown {
  const raw = formData.get("payload");
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function toMovementInputs(
  saleId: string,
  date: Date,
  items: Array<{ productId: string; qty: Decimal.Value }>,
  revert: boolean
): MovementInput[] {
  return items.map((item) => {
    const quantity = new Decimal(item.qty);
    return {
      productId: item.productId,
      change: revert ? quantity : quantity.negated(),
      date,
      reason: revert ? ("REVERSAL" as const) : ("SALE" as const),
      refType: "SALE" as const,
      refId: saleId
    };
  });
}

async function allocateInvoiceNo(tx: Prisma.TransactionClient, date: Date, prefix: string) {
  const financialYear = financialYearLabel(date);
  await tx.invoiceCounter.upsert({
    where: { financialYear },
    create: { financialYear, lastNumber: 0 },
    update: {}
  });
  const rows = await tx.$queryRaw<Array<{ id: string; lastNumber: number }>>`
    SELECT "id", "lastNumber" FROM "InvoiceCounter" WHERE "financialYear" = ${financialYear} FOR UPDATE
  `;
  if (rows.length !== 1) throw new Error("Invoice counter could not be locked.");
  const updated = await tx.invoiceCounter.update({
    where: { id: rows[0].id },
    data: { lastNumber: { increment: 1 } }
  });
  return { invoiceNo: formatInvoiceNo(prefix, financialYear, updated.lastNumber), financialYear };
}

async function runSaleTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction((tx) => work(tx));
    } catch (error) {
      lastError = error;
      const code = typeof error === "object" && error !== null ? (error as { code?: string }).code : undefined;
      if (code !== "P2002") throw error;
    }
  }
  throw lastError;
}

export async function saveSale(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = saleSchema.safeParse(parsePayload(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the sale and try again." };
  const data = parsed.data;

  try {
    await assertWritesAllowed();
    const [settings, party, products] = await Promise.all([
      prisma.settings.findUnique({ where: { id: 1 } }),
      prisma.party.findUnique({ where: { id: data.partyId } }),
      prisma.product.findMany({ where: { id: { in: data.items.map((item) => item.productId) } } })
    ]);
    if (!party || party.type !== "CUSTOMER") return { error: "Choose a customer." };
    const productMap = new Map(products.map((product) => [product.id, product]));
    for (const item of data.items) {
      const product = productMap.get(item.productId);
      if (!product) return { error: "One of the selected products no longer exists." };
      const qty = new Decimal(item.qty);
      if (!qty.eq(qty.trunc())) return { error: `${product.name}: quantity must be a whole number of pieces.` };
    }

    const date = parseDateOnly(data.date);
    const businessState = settings?.state ?? "";
    const prefix = settings?.invoicePrefix?.trim() || "KYB";
    const intraState = isIntraState(businessState, data.placeOfSupplyState);
    const lineTotals = data.items.map((item) => computeLine({
      quantity: new Decimal(item.qty),
      price: new Decimal(item.price),
      gstRate: (data.isGst ? item.gstRate : "ZERO") as GstRateKey,
      isGst: data.isGst,
      pricesIncludeGst: data.pricesIncludeGst,
      intraState
    }));
    const roundOff = computedRoundOff(lineTotals);
    if (!FLAT_SALE_ROUND_OFF_PATTERN.test(roundOff.toFixed(2))) {
      return { error: "Could not compute the round off." };
    }
    const grandTotal = grandTotalWithRoundOff(lineTotals, roundOff);
    const computed: ComputedSaleItem[] = data.items.map((item, index) => ({
      productId: item.productId,
      qty: new Decimal(item.qty),
      weight: item.weight === "" ? null : item.weight,
      price: new Decimal(item.price),
      gstRate: (data.isGst ? item.gstRate : "ZERO") as GstRateKey,
      ...lineTotals[index]
    }));

    const result: ActionState = await runSaleTransaction(async (tx) => {
      if (data.id) {
        const before = await tx.sale.findUnique({ where: { id: data.id }, include: { items: true } });
        if (!before || before.deletedAt) return { error: "That sale is not available." };
        await applyMovements(tx, [
          ...toMovementInputs(before.id, before.date, before.items.map((item) => ({ productId: item.productId, qty: item.qty })), true),
          ...toMovementInputs(before.id, date, computed.map((item) => ({ productId: item.productId, qty: item.qty })), false)
        ]);
        await tx.saleItem.deleteMany({ where: { saleId: before.id } });
        await tx.saleItem.createMany({ data: computed.map((item) => ({ saleId: before.id, ...item })) });
      const stock = await currentStock(tx, computed.map((item) => ({ productId: item.productId, change: new Decimal(0) })));
      for (const item of computed) {
        const available = stock.get(`product:${item.productId}`) ?? new Decimal(0);
        if (item.qty.gt(available)) {
          const product = productMap.get(item.productId);
          return { error: `Only ${available.toFixed(0)} piece(s) of ${product?.name ?? "this product"} available.` };
        }
      }
        const after = await tx.sale.update({
          where: { id: before.id },
          data: {
            partyId: data.partyId,
            date,
            isGst: data.isGst,
            pricesIncludeGst: data.pricesIncludeGst,
            placeOfSupplyState: data.placeOfSupplyState,
            roundOff,
            grandTotal
          },
          include: { items: true }
        });
        await writeAudit(tx, { action: "UPDATE", entity: "Sale", entityId: after.id, before, after });
        return { success: "Sale saved." };
      }

      const { invoiceNo, financialYear } = await allocateInvoiceNo(tx, date, prefix);
      const sale = await tx.sale.create({
        data: {
          partyId: data.partyId,
          date,
          invoiceNo,
          financialYear,
          isGst: data.isGst,
          pricesIncludeGst: data.pricesIncludeGst,
          placeOfSupplyState: data.placeOfSupplyState,
          roundOff,
          grandTotal
        }
      });
      await tx.saleItem.createMany({ data: computed.map((item) => ({ saleId: sale.id, ...item })) });
      const stock = await currentStock(tx, computed.map((item) => ({ productId: item.productId, change: new Decimal(0) })));
      for (const item of computed) {
        const available = stock.get(`product:${item.productId}`) ?? new Decimal(0);
        if (item.qty.gt(available)) {
          const product = productMap.get(item.productId);
          return { error: `Only ${available.toFixed(0)} piece(s) of ${product?.name ?? "this product"} available.` };
        }
      }
      await applyMovements(tx, toMovementInputs(sale.id, date, computed.map((item) => ({ productId: item.productId, qty: item.qty })), false));
      const created = await tx.sale.findUnique({ where: { id: sale.id }, include: { items: true } });
      await writeAudit(tx, { action: "CREATE", entity: "Sale", entityId: sale.id, after: created });
      return { success: `Sale saved as ${invoiceNo}.` };
    });

    if (result.success) {
      revalidatePath("/sales");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("sales.save", error);
    return { error: "Could not save the sale. Try again." };
  }
}

export async function deleteSale(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.sale.findUnique({ where: { id: parsed.data.id }, include: { items: true } });
      if (!before || before.deletedAt) return { error: "That sale is not available." };
      const after = await tx.sale.update({
        where: { id: before.id },
        data: { deletedAt: new Date() },
        include: { items: true }
      });
      await applyMovements(
        tx,
        toMovementInputs(before.id, before.date, before.items.map((item) => ({ productId: item.productId, qty: item.qty })), true)
      );
      await writeAudit(tx, { action: "DELETE", entity: "Sale", entityId: before.id, before, after });
      return { success: "Sale deleted." };
    });
    if (result.success) {
      revalidatePath("/sales");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("sales.delete", error);
    return { error: "Could not delete the sale. Try again." };
  }
}

export async function restoreSale(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.sale.findUnique({ where: { id: parsed.data.id }, include: { items: true } });
      if (!before || !before.deletedAt) return { error: "That sale is not deleted." };
      const after = await tx.sale.update({
        where: { id: before.id },
        data: { deletedAt: null },
        include: { items: true }
      });
      await applyMovements(
        tx,
        toMovementInputs(before.id, before.date, before.items.map((item) => ({ productId: item.productId, qty: item.qty })), false)
      );
      await writeAudit(tx, { action: "RESTORE", entity: "Sale", entityId: before.id, before, after });
      return { success: "Sale restored." };
    });
    if (result.success) {
      revalidatePath("/sales");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("sales.restore", error);
    return { error: "Could not restore the sale. Try again." };
  }
}

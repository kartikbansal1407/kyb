"use server";

import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { applyMovements } from "@/lib/stock";
import { StockError } from "@/lib/stock-logic";
import { parseDateOnly } from "@/lib/dates";
import { computeLine, grandTotalWithRoundOff, isIntraState, type GstRateKey } from "@/lib/money";
import { dateOnlySchema, decimalSchema, gstRateSchema, roundOffSchema, uuidSchema } from "@/lib/schemas";
import { logServerError } from "@/lib/logger";

const itemSchema = z.object({
  materialId: uuidSchema,
  quantity: decimalSchema({ places: 3, max: "1000000", label: "Quantity" }),
  rate: decimalSchema({ places: 2, max: "1000000", label: "Rate" }),
  gstRate: gstRateSchema
}).strict();

const purchaseSchema = z.object({
  id: uuidSchema.optional(),
  partyId: uuidSchema,
  date: dateOnlySchema,
  supplierBillNo: z.string().trim().max(100),
  isGst: z.boolean(),
  pricesIncludeGst: z.boolean(),
  roundOff: roundOffSchema,
  items: z.array(itemSchema).min(1, "Add at least one item.").max(200)
}).strict();

const idSchema = z.object({ id: uuidSchema }).strict();

interface ActionState {
  error?: string;
  success?: string;
}

interface ComputedItem {
  materialId: string;
  quantity: Decimal;
  rate: Decimal;
  gstRate: "ZERO" | "FIVE" | "TWELVE" | "EIGHTEEN" | "TWENTY_EIGHT";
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

export async function savePurchase(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = purchaseSchema.safeParse(parsePayload(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the purchase and try again." };
  const data = parsed.data;

  try {
    await assertWritesAllowed();

    const [settings, party, materials] = await Promise.all([
      prisma.settings.findUnique({ where: { id: 1 } }),
      prisma.party.findUnique({ where: { id: data.partyId } }),
      prisma.rawMaterial.findMany({ where: { id: { in: data.items.map((item) => item.materialId) } } })
    ]);
    if (!party || party.type !== "SUPPLIER") return { error: "Choose a supplier." };
    const materialMap = new Map(materials.map((material) => [material.id, material]));
    for (const item of data.items) {
      const material = materialMap.get(item.materialId);
      if (!material) return { error: "One of the selected materials no longer exists." };
      const quantity = new Decimal(item.quantity);
      if (material.unit === "PIECE") {
        if (!quantity.eq(quantity.trunc())) return { error: `${material.name}: quantity must be a whole number.` };
        if (quantity.gt(1000000)) return { error: `${material.name}: quantity cannot exceed 1000000.` };
      } else if (quantity.gt(100000)) {
        return { error: `${material.name}: quantity cannot exceed 100000.` };
      }
    }

    const date = parseDateOnly(data.date);
    const businessState = settings?.state ?? "";
    const intraState = isIntraState(businessState, party.state);
    const computed: ComputedItem[] = data.items.map((item) => {
      const line = computeLine({
        quantity: new Decimal(item.quantity),
        price: new Decimal(item.rate),
        gstRate: (data.isGst ? item.gstRate : "ZERO") as GstRateKey,
        isGst: data.isGst,
        pricesIncludeGst: data.pricesIncludeGst,
        intraState
      });
      return {
        materialId: item.materialId,
        quantity: new Decimal(item.quantity),
        rate: new Decimal(item.rate),
        gstRate: (data.isGst ? item.gstRate : "ZERO") as ComputedItem["gstRate"],
        ...line
      };
    });
    const roundOff = new Decimal(data.roundOff);
    const grandTotal = grandTotalWithRoundOff(computed, roundOff);
    const supplierBillNo = data.supplierBillNo ? data.supplierBillNo : null;

    const result: ActionState = await prisma.$transaction(async (tx) => {
      if (data.id) {
        const before = await tx.purchase.findUnique({
          where: { id: data.id },
          include: { items: true }
        });
        if (!before || before.deletedAt) return { error: "That purchase is not available." };

        const reversals = before.items.map((item) => ({
          materialId: item.materialId,
          change: item.quantity.negated(),
          date: before.date,
          reason: "REVERSAL" as const,
          refType: "PURCHASE" as const,
          refId: before.id
        }));
        const additions = computed.map((item) => ({
          materialId: item.materialId,
          change: item.quantity,
          date,
          reason: "PURCHASE" as const,
          refType: "PURCHASE" as const,
          refId: before.id
        }));
        await applyMovements(tx, [...reversals, ...additions]);

        await tx.purchaseItem.deleteMany({ where: { purchaseId: before.id } });
        await tx.purchaseItem.createMany({
          data: computed.map((item) => ({ purchaseId: before.id, ...item }))
        });
        const after = await tx.purchase.update({
          where: { id: before.id },
          data: { partyId: data.partyId, date, supplierBillNo, isGst: data.isGst, pricesIncludeGst: data.pricesIncludeGst, roundOff, grandTotal },
          include: { items: true }
        });
        await writeAudit(tx, { action: "UPDATE", entity: "Purchase", entityId: after.id, before, after });
        return { success: "Purchase saved." };
      }

      const purchase = await tx.purchase.create({
        data: { partyId: data.partyId, date, supplierBillNo, isGst: data.isGst, pricesIncludeGst: data.pricesIncludeGst, roundOff, grandTotal }
      });
      await tx.purchaseItem.createMany({
        data: computed.map((item) => ({ purchaseId: purchase.id, ...item }))
      });
      await applyMovements(tx, computed.map((item) => ({
        materialId: item.materialId,
        change: item.quantity,
        date,
        reason: "PURCHASE" as const,
        refType: "PURCHASE" as const,
        refId: purchase.id
      })));
      const created = await tx.purchase.findUnique({ where: { id: purchase.id }, include: { items: true } });
      await writeAudit(tx, { action: "CREATE", entity: "Purchase", entityId: purchase.id, after: created });
      return { success: "Purchase saved." };
    });

    if (result.success) {
      revalidatePath("/purchases");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("purchases.save", error);
    return { error: "Could not save the purchase. Try again." };
  }
}

export async function deletePurchase(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.purchase.findUnique({ where: { id: parsed.data.id }, include: { items: true } });
      if (!before || before.deletedAt) return { error: "That purchase is not available." };
      const after = await tx.purchase.update({ where: { id: before.id }, data: { deletedAt: new Date() }, include: { items: true } });
      await applyMovements(tx, before.items.map((item) => ({
        materialId: item.materialId,
        change: item.quantity.negated(),
        date: before.date,
        reason: "REVERSAL" as const,
        refType: "PURCHASE" as const,
        refId: before.id
      })));
      await writeAudit(tx, { action: "DELETE", entity: "Purchase", entityId: before.id, before, after });
      return { success: "Purchase deleted." };
    });
    if (result.success) {
      revalidatePath("/purchases");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("purchases.delete", error);
    return { error: "Could not delete the purchase. Try again." };
  }
}

export async function restorePurchase(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.purchase.findUnique({ where: { id: parsed.data.id }, include: { items: true } });
      if (!before || !before.deletedAt) return { error: "That purchase is not deleted." };
      const after = await tx.purchase.update({ where: { id: before.id }, data: { deletedAt: null }, include: { items: true } });
      await applyMovements(tx, before.items.map((item) => ({
        materialId: item.materialId,
        change: item.quantity,
        date: before.date,
        reason: "PURCHASE" as const,
        refType: "PURCHASE" as const,
        refId: before.id
      })));
      await writeAudit(tx, { action: "RESTORE", entity: "Purchase", entityId: before.id, before, after });
      return { success: "Purchase restored." };
    });
    if (result.success) {
      revalidatePath("/purchases");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("purchases.restore", error);
    return { error: "Could not restore the purchase. Try again." };
  }
}

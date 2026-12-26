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
import { dateOnlySchema, decimalSchema, uuidSchema } from "@/lib/schemas";
import { logServerError } from "@/lib/logger";

const adjustmentSchema = z.object({
  date: dateOnlySchema,
  targetType: z.enum(["material", "product"]),
  targetId: uuidSchema,
  change: decimalSchema({ places: 3, max: "1000000", signed: true, label: "Change" }),
  unitRate: z.union([
    z.literal(""),
    decimalSchema({ places: 2, max: "1000000", label: "Unit rate" })
  ]),
  reason: z.enum(["OPENING", "PHYSICAL_COUNT", "DAMAGE", "OTHER"]),
  note: z.string().trim().max(500)
}).strict();

const idSchema = z.object({ id: uuidSchema }).strict();

interface ActionState {
  error?: string;
  success?: string;
}

function validateStockChange(change: Decimal, unit?: "KG" | "METRE" | "PIECE"): string | null {
  const abs = change.abs();
  if (unit === "KG" || unit === "METRE") {
    if (abs.gt(100000)) return "Quantity cannot exceed 100000 for KG or METRE materials.";
    return null;
  }
  if (!change.eq(change.trunc())) return "This quantity must be a whole number.";
  if (abs.gt(1000000)) return "Quantity cannot exceed 1000000 pieces.";
  return null;
}

export async function createAdjustment(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = adjustmentSchema.safeParse({
    date: formData.get("date"),
    targetType: formData.get("targetType"),
    targetId: formData.get("targetId"),
    change: formData.get("change"),
    unitRate: formData.get("unitRate") ?? "",
    reason: formData.get("reason"),
    note: formData.get("note") ?? ""
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields and try again." };

  const data = parsed.data;
  const change = new Decimal(data.change);
  const unitRate = data.unitRate === "" ? null : new Decimal(data.unitRate);
  const date = parseDateOnly(data.date);

  try {
    await assertWritesAllowed();

    if (data.targetType === "material") {
      const material = await prisma.rawMaterial.findUnique({ where: { id: data.targetId } });
      if (!material) return { error: "That raw material does not exist." };
      const changeError = validateStockChange(change, material.unit);
      if (changeError) return { error: changeError };
      if (data.reason === "OPENING" && unitRate === null) {
        return { error: "An OPENING adjustment of a raw material requires a unit rate." };
      }
    } else {
      if (data.reason === "OPENING") {
        return { error: "Set product opening stock and its cost in Costing → Opening stock cost." };
      }
      const product = await prisma.product.findUnique({ where: { id: data.targetId } });
      if (!product) return { error: "That product does not exist." };
      const changeError = validateStockChange(change);
      if (changeError) return { error: changeError };
      if (unitRate !== null) {
        return { error: "Product stock adjustments do not take a cost. Use Costing for opening stock cost." };
      }
    }

    const result: ActionState = await prisma.$transaction(async (tx) => {
      const adjustment = await tx.stockAdjustment.create({
        data: {
          date,
          materialId: data.targetType === "material" ? data.targetId : null,
          productId: data.targetType === "product" ? data.targetId : null,
          change,
          unitRate,
          reason: data.reason,
          note: data.note || null
        }
      });
      await applyMovements(tx, [{
        materialId: adjustment.materialId ?? undefined,
        productId: adjustment.productId ?? undefined,
        change,
        date,
        reason: "ADJUSTMENT",
        refType: "ADJUSTMENT",
        refId: adjustment.id
      }]);
      await writeAudit(tx, { action: "CREATE", entity: "StockAdjustment", entityId: adjustment.id, after: adjustment });
      return { success: "Stock adjustment saved." };
    });

    revalidatePath("/adjustments");
    revalidatePath("/stock-ledger");
    revalidatePath("/dashboard");
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("adjustments.create", error);
    return { error: "Could not save the stock adjustment. Try again." };
  }
}

export async function deleteAdjustment(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.stockAdjustment.findUnique({ where: { id: parsed.data.id } });
      if (!before || before.deletedAt) return { error: "That adjustment is not available." };
      const after = await tx.stockAdjustment.update({
        where: { id: before.id },
        data: { deletedAt: new Date() }
      });
      await applyMovements(tx, [{
        materialId: before.materialId ?? undefined,
        productId: before.productId ?? undefined,
        change: before.change.negated(),
        date: before.date,
        reason: "REVERSAL",
        refType: "ADJUSTMENT",
        refId: before.id
      }]);
      await writeAudit(tx, { action: "DELETE", entity: "StockAdjustment", entityId: before.id, before, after });
      return { success: "Adjustment deleted." };
    });
    revalidatePath("/adjustments");
    revalidatePath("/stock-ledger");
    revalidatePath("/dashboard");
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("adjustments.delete", error);
    return { error: "Could not delete the stock adjustment. Try again." };
  }
}

export async function restoreAdjustment(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.stockAdjustment.findUnique({ where: { id: parsed.data.id } });
      if (!before || !before.deletedAt) return { error: "That adjustment is not deleted." };
      const after = await tx.stockAdjustment.update({
        where: { id: before.id },
        data: { deletedAt: null }
      });
      await applyMovements(tx, [{
        materialId: before.materialId ?? undefined,
        productId: before.productId ?? undefined,
        change: before.change,
        date: before.date,
        reason: "ADJUSTMENT",
        refType: "ADJUSTMENT",
        refId: before.id
      }]);
      await writeAudit(tx, { action: "RESTORE", entity: "StockAdjustment", entityId: before.id, before, after });
      return { success: "Adjustment restored." };
    });
    revalidatePath("/adjustments");
    revalidatePath("/stock-ledger");
    revalidatePath("/dashboard");
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("adjustments.restore", error);
    return { error: "Could not restore the stock adjustment. Try again." };
  }
}

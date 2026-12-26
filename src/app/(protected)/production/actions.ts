"use server";

import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { applyMovements, currentStock, type MovementInput } from "@/lib/stock";
import { StockError } from "@/lib/stock-logic";
import { batchMovements, reversalMovements, type BatchMovement } from "@/lib/batch-logic";
import { recipeQuantities, snapshotBatchCost } from "@/lib/costing-logic";
import { materialRatesFor } from "@/lib/costing";
import { parseDateOnly } from "@/lib/dates";
import { dateOnlySchema, decimalSchema, uuidSchema } from "@/lib/schemas";
import { logServerError } from "@/lib/logger";

const batchSchema = z.object({
  id: uuidSchema.optional(),
  productId: uuidSchema,
  workerId: uuidSchema,
  date: dateOnlySchema,
  qtyMade: decimalSchema({ places: 3, max: "1000000", label: "Quantity made" }),
  reapplyRecipe: z.boolean().optional()
}).strict();

const idSchema = z.object({ id: uuidSchema }).strict();

interface ActionState {
  error?: string;
  success?: string;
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
  batchId: string,
  date: Date,
  movements: BatchMovement[]
): MovementInput[] {
  return movements.map((movement) => ({
    materialId: movement.materialId,
    productId: movement.productId,
    change: movement.change,
    date,
    reason: movement.reason,
    refType: "BATCH" as const,
    refId: batchId
  }));
}

interface SnapshotLine {
  materialId: string;
  name: string;
  unit: string;
  qtyPerPiece: Decimal.Value;
  wastagePercent: Decimal.Value;
  unitRate: Decimal.Value | null;
}

export async function saveBatch(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = batchSchema.safeParse(parsePayload(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the batch and try again." };
  const data = parsed.data;

  try {
    await assertWritesAllowed();

    const qtyMade = new Decimal(data.qtyMade);
    if (!qtyMade.eq(qtyMade.trunc())) return { error: "Quantity made must be a whole number of pieces." };

    const worker = await prisma.worker.findUnique({ where: { id: data.workerId } });
    if (!worker) return { error: "Choose a worker." };

    const date = parseDateOnly(data.date);
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: data.productId },
        include: {
          recipe: { include: { material: true }, orderBy: { createdAt: "asc" } },
          miscCosts: { where: { isActive: true }, orderBy: { createdAt: "asc" } }
        }
      });
      if (!product) return { error: "Choose a product." };

      const before = data.id
        ? await tx.productionBatch.findUnique({
            where: { id: data.id },
            include: {
              materials: { include: { material: true } },
              miscCosts: { orderBy: { createdAt: "asc" } }
            }
          })
        : null;
      if (data.id && (!before || before.deletedAt)) return { error: "That batch is not available." };

      const useCurrentRecipe = !before || Boolean(data.reapplyRecipe) || before.productId !== data.productId;

      let lines: SnapshotLine[];
      let labourPerPiece: Decimal.Value;
      let miscCosts: Array<{ name: string; amountPerPiece: Decimal.Value }>;

      if (useCurrentRecipe) {
        if (product.recipe.length === 0) {
          return { error: "This product has no recipe. Add raw materials to its recipe before producing it." };
        }
        const rates = await materialRatesFor(tx, product.recipe.map((line) => line.materialId));
        lines = product.recipe.map((line) => ({
          materialId: line.materialId,
          name: line.material.name,
          unit: line.material.unit,
          qtyPerPiece: line.qtyPerPiece.toString(),
          wastagePercent: line.wastagePercent.toString(),
          unitRate: rates.get(line.materialId) ?? null
        }));
        labourPerPiece = product.pieceRate.toString();
        miscCosts = product.miscCosts.map((line) => ({
          name: line.name,
          amountPerPiece: line.amountPerPiece.toString()
        }));
      } else {
        lines = before.materials.map((line) => ({
          materialId: line.materialId,
          name: line.material.name,
          unit: line.material.unit,
          qtyPerPiece: line.qtyPerPiece.toString(),
          wastagePercent: line.wastagePercent.toString(),
          unitRate: line.unitRate === null ? null : line.unitRate.toString()
        }));
        labourPerPiece = before.labourCost.div(before.qtyMade);
        miscCosts = before.miscCosts.map((line) => ({
          name: line.name,
          amountPerPiece: line.amountPerPiece.toString()
        }));
      }

      const quantities = recipeQuantities(qtyMade, lines);
      const cost = snapshotBatchCost({
        qtyMade,
        labourPerPiece,
        materials: quantities.map((line, index) => ({
          quantityUsed: line.quantityUsed,
          unitRate: lines[index]!.unitRate
        })),
        miscCosts
      });

      const materialData = quantities.map((line, index) => ({
        materialId: line.materialId,
        quantityUsed: line.quantityUsed.toFixed(3),
        wastage: line.wastage.toFixed(3),
        qtyPerPiece: new Decimal(line.qtyPerPiece).toFixed(4),
        wastagePercent: new Decimal(line.wastagePercent).toFixed(2),
        unitRate: lines[index]!.unitRate === null ? null : new Decimal(lines[index]!.unitRate as Decimal.Value).toFixed(2),
        cost: cost.materialLineCosts[index].toFixed(2)
      }));
      const miscData = cost.miscLines.map((line) => ({
        name: line.name,
        amountPerPiece: line.amountPerPiece.toFixed(2),
        total: line.total.toFixed(2)
      }));
      const batchCost = {
        materialCost: cost.materialCost.toFixed(2),
        labourCost: cost.labourCost.toFixed(2),
        miscCost: cost.miscCost.toFixed(2),
        totalCost: cost.totalCost.toFixed(2),
        costPerPiece: cost.costPerPiece.toFixed(2),
        hasMissingRate: cost.hasMissingRate
      };

      const newMovements = batchMovements(
        product.id,
        qtyMade,
        quantities.map((line) => ({ materialId: line.materialId, quantityUsed: line.quantityUsed }))
      );

      if (before) {
        const oldMovements = batchMovements(
          before.productId,
          before.qtyMade,
          before.materials.map((line) => ({ materialId: line.materialId, quantityUsed: line.quantityUsed }))
        );
        await applyMovements(tx, [
          ...toMovementInputs(before.id, before.date, reversalMovements(oldMovements)),
          ...toMovementInputs(before.id, date, newMovements)
        ]);

        await tx.batchMaterial.deleteMany({ where: { batchId: before.id } });
        await tx.batchMaterial.createMany({
          data: materialData.map((line) => ({ batchId: before.id, ...line }))
        });
        await tx.batchMiscCost.deleteMany({ where: { batchId: before.id } });
        if (miscData.length > 0) {
          await tx.batchMiscCost.createMany({
            data: miscData.map((line) => ({ batchId: before.id, ...line }))
          });
        }
        const after = await tx.productionBatch.update({
          where: { id: before.id },
          data: {
            productId: product.id,
            workerId: data.workerId,
            date,
            qtyMade,
            ...batchCost
          },
          include: { materials: true, miscCosts: true }
        });
        await writeAudit(tx, { action: "UPDATE", entity: "ProductionBatch", entityId: after.id, before, after });
        return { success: "Batch saved." };
      }

      const batch = await tx.productionBatch.create({
        data: {
          productId: product.id,
          workerId: data.workerId,
          date,
          qtyMade,
          ...batchCost
        }
      });
      await tx.batchMaterial.createMany({
        data: materialData.map((line) => ({ batchId: batch.id, ...line }))
      });
      if (miscData.length > 0) {
        await tx.batchMiscCost.createMany({
          data: miscData.map((line) => ({ batchId: batch.id, ...line }))
        });
      }
      await applyMovements(tx, toMovementInputs(batch.id, date, newMovements));
      const created = await tx.productionBatch.findUnique({
        where: { id: batch.id },
        include: { materials: true, miscCosts: true }
      });
      await writeAudit(tx, { action: "CREATE", entity: "ProductionBatch", entityId: batch.id, after: created });
      return { success: "Batch saved." };
    });

    if (result.success) {
      revalidatePath("/production");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
      revalidatePath("/costing");
      revalidatePath("/costing/batches");
      revalidatePath("/costing/production-cost");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("production.save", error);
    return { error: "Could not save the batch. Try again." };
  }
}

export async function deleteBatch(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.productionBatch.findUnique({ where: { id: parsed.data.id }, include: { materials: true, product: true } });
      if (!before || before.deletedAt) return { error: "That batch is not available." };
      const after = await tx.productionBatch.update({
        where: { id: before.id },
        data: { deletedAt: new Date() },
        include: { materials: true }
      });
      const productStock = await currentStock(tx, [{ productId: before.productId, change: new Decimal(0) }]);
      const available = productStock.get(`product:${before.productId}`) ?? new Decimal(0);
      if (available.lt(before.qtyMade)) {
        const sold = before.qtyMade.minus(available);
        return { error: `Cannot delete this batch: ${sold.toFixed(0)} piece(s) of ${before.product.name} have already been sold. Only ${available.toFixed(0)} piece(s) in stock.` };
      }
      const oldMovements = batchMovements(before.productId, before.qtyMade, before.materials.map((item) => ({
        materialId: item.materialId,
        quantityUsed: item.quantityUsed
      })));
      await applyMovements(tx, toMovementInputs(before.id, before.date, reversalMovements(oldMovements)));
      await writeAudit(tx, { action: "DELETE", entity: "ProductionBatch", entityId: before.id, before, after });
      return { success: "Batch deleted." };
    });
    if (result.success) {
      revalidatePath("/production");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
      revalidatePath("/costing/batches");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("production.delete", error);
    return { error: "Could not delete the batch. Try again." };
  }
}

export async function restoreBatch(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.productionBatch.findUnique({ where: { id: parsed.data.id }, include: { materials: true } });
      if (!before || !before.deletedAt) return { error: "That batch is not deleted." };
      const after = await tx.productionBatch.update({
        where: { id: before.id },
        data: { deletedAt: null },
        include: { materials: true }
      });
      const original = batchMovements(before.productId, before.qtyMade, before.materials.map((item) => ({
        materialId: item.materialId,
        quantityUsed: item.quantityUsed
      })));
      await applyMovements(tx, toMovementInputs(before.id, before.date, original));
      await writeAudit(tx, { action: "RESTORE", entity: "ProductionBatch", entityId: before.id, before, after });
      return { success: "Batch restored." };
    });
    if (result.success) {
      revalidatePath("/production");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
      revalidatePath("/costing/batches");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("production.restore", error);
    return { error: "Could not restore the batch. Try again." };
  }
}

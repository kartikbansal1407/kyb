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
import { dateOnlySchema, decimalSchema, gstRateSchema, uuidSchema } from "@/lib/schemas";
import { logServerError } from "@/lib/logger";

const addMiscSchema = z.object({
  productId: uuidSchema,
  name: z.string().trim().min(1, "Name is required.").max(200),
  amountPerPiece: decimalSchema({ places: 2, max: "10000", label: "Amount per piece" })
}).strict();

const updateMiscSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, "Name is required.").max(200),
  amountPerPiece: decimalSchema({ places: 2, max: "10000", label: "Amount per piece" })
}).strict();

const toggleMiscSchema = z.object({
  id: uuidSchema,
  active: z.enum(["true", "false"])
}).strict();

const recipeLineSchema = z.object({
  materialId: uuidSchema,
  qtyPerPiece: decimalSchema({ places: 4, max: "10000", label: "Quantity per piece" }),
  wastagePercent: decimalSchema({ places: 2, max: "100", label: "Wastage %", allowZero: true })
}).strict();

const idSchema = z.object({ id: uuidSchema }).strict();

const openingSchema = z.object({
  productId: uuidSchema,
  date: dateOnlySchema,
  quantity: decimalSchema({ places: 0, max: "1000000", label: "Opening pieces" }),
  unitRate: decimalSchema({ places: 2, max: "1000000", label: "Cost per piece" }),
  note: z.string().trim().max(500)
}).strict();

interface ActionState {
  error?: string;
  success?: string;
}

function revalidateCosting(productId?: string) {
  revalidatePath("/costing");
  revalidatePath("/costing/batches");
  revalidatePath("/costing/opening-stock");
  revalidatePath("/costing/production-cost");
  if (productId) revalidatePath(`/costing/products/${productId}`);
}

export async function addMiscCost(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = addMiscSchema.safeParse({
    productId: formData.get("productId"),
    name: formData.get("name"),
    amountPerPiece: formData.get("amountPerPiece")
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the misc cost and try again." };

  try {
    await assertWritesAllowed();
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: parsed.data.productId } });
      if (!product) throw new Error("Product not found.");
      const created = await tx.productMiscCost.create({
        data: {
          productId: parsed.data.productId,
          name: parsed.data.name,
          amountPerPiece: parsed.data.amountPerPiece
        }
      });
      await writeAudit(tx, { action: "CREATE", entity: "ProductMiscCost", entityId: created.id, after: created });
    });
    revalidateCosting(parsed.data.productId);
    return { success: "Misc cost added." };
  } catch (error) {
    logServerError("costing.addMisc", error);
    return { error: "Could not add the misc cost. Try again." };
  }
}

export async function updateMiscCost(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = updateMiscSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    amountPerPiece: formData.get("amountPerPiece")
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the misc cost and try again." };

  try {
    await assertWritesAllowed();
    const productId = await prisma.$transaction(async (tx) => {
      const before = await tx.productMiscCost.findUnique({ where: { id: parsed.data.id } });
      if (!before) throw new Error("Misc cost not found.");
      const after = await tx.productMiscCost.update({
        where: { id: before.id },
        data: { name: parsed.data.name, amountPerPiece: parsed.data.amountPerPiece }
      });
      await writeAudit(tx, { action: "UPDATE", entity: "ProductMiscCost", entityId: after.id, before, after });
      return after.productId;
    });
    revalidateCosting(productId);
    return { success: "Misc cost saved." };
  } catch (error) {
    logServerError("costing.updateMisc", error);
    return { error: "Could not save the misc cost. Try again." };
  }
}

export async function setMiscCostActive(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = toggleMiscSchema.safeParse({
    id: formData.get("id"),
    active: formData.get("active")
  });
  if (!parsed.success) return { error: "Invalid request." };
  const active = parsed.data.active === "true";

  try {
    await assertWritesAllowed();
    const productId = await prisma.$transaction(async (tx) => {
      const before = await tx.productMiscCost.findUnique({ where: { id: parsed.data.id } });
      if (!before) throw new Error("Misc cost not found.");
      const after = await tx.productMiscCost.update({
        where: { id: before.id },
        data: { isActive: active }
      });
      await writeAudit(tx, {
        action: active ? "RESTORE" : "ARCHIVE",
        entity: "ProductMiscCost",
        entityId: after.id,
        before,
        after
      });
      return after.productId;
    });
    revalidateCosting(productId);
    return { success: active ? "Misc cost reactivated." : "Misc cost deactivated." };
  } catch (error) {
    logServerError("costing.setMiscActive", error);
    return { error: "Could not update the misc cost. Try again." };
  }
}

export async function deleteMiscCost(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const productId = await prisma.$transaction(async (tx) => {
      const before = await tx.productMiscCost.findUnique({ where: { id: parsed.data.id } });
      if (!before) throw new Error("Misc cost not found.");
      await tx.productMiscCost.delete({ where: { id: before.id } });
      await writeAudit(tx, { action: "DELETE", entity: "ProductMiscCost", entityId: before.id, before });
      return before.productId;
    });
    revalidateCosting(productId);
    return { success: "Misc cost deleted." };
  } catch (error) {
    logServerError("costing.deleteMisc", error);
    return { error: "Could not delete the misc cost. Try again." };
  }
}

const miscLineSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Name is required.").max(200),
  amountPerPiece: decimalSchema({ places: 2, max: "10000", label: "Amount per piece", allowZero: true })
}).strict();

const saveProductCostingSchema = z.object({
  id: uuidSchema.optional(),
  name: z.string().trim().min(1, "Name is required.").max(200),
  color: z.string().trim().min(1, "Colour is required.").max(100),
  sellingPrice: decimalSchema({ places: 2, max: "1000000", label: "Selling price" }),
  pieceRate: decimalSchema({ places: 2, max: "10000", label: "Labour cost per piece" }),
  hsnCode: z.string().trim().min(1, "HSN code is required.").max(20),
  gstRate: gstRateSchema,
  recipe: z.array(recipeLineSchema).min(1, "Add at least one raw material."),
  misc: z.array(miscLineSchema)
}).strict();

export async function saveProductCosting(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const raw = formData.get("payload");
  if (typeof raw !== "string") return { error: "Invalid request." };
  const parsed = saveProductCostingSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the costing and try again." };
  const data = parsed.data;

  try {
    await assertWritesAllowed();
    const productId = await prisma.$transaction(async (tx) => {
      const existing = data.id ? await tx.product.findUnique({ where: { id: data.id }, include: { recipe: true, miscCosts: true } }) : null;
      if (data.id && !existing) return { error: "That product no longer exists." } as unknown as string;

      const product = data.id
        ? await tx.product.update({
            where: { id: data.id },
            data: {
              name: data.name,
              color: data.color,
              sellingPrice: data.sellingPrice,
              pieceRate: data.pieceRate,
              hsnCode: data.hsnCode,
              gstRate: data.gstRate
            }
          })
        : await tx.product.create({
            data: {
              name: data.name,
              color: data.color,
              sellingPrice: data.sellingPrice,
              pieceRate: data.pieceRate,
              hsnCode: data.hsnCode,
              gstRate: data.gstRate,
              isActive: true
            }
          });
      await writeAudit(tx, {
        action: data.id ? "UPDATE" : "CREATE",
        entity: "Product",
        entityId: product.id,
        before: data.id ? existing : undefined,
        after: product
      });

      const seen = new Set<string>();
      for (const line of data.recipe) {
        if (seen.has(line.materialId)) return { error: "Each raw material can appear only once." } as unknown as string;
        seen.add(line.materialId);
      }

      await tx.productMaterial.deleteMany({ where: { productId: product.id } });
      if (data.recipe.length > 0) {
        await tx.productMaterial.createMany({
          data: data.recipe.map((line) => ({
            productId: product.id,
            materialId: line.materialId,
            qtyPerPiece: line.qtyPerPiece,
            wastagePercent: line.wastagePercent
          }))
        });
      }
      await writeAudit(tx, {
        action: "UPDATE",
        entity: "ProductRecipe",
        entityId: product.id,
        before: existing?.recipe,
        after: data.recipe
      });

      await tx.productMiscCost.deleteMany({ where: { productId: product.id } });
      if (data.misc.length > 0) {
        await tx.productMiscCost.createMany({
          data: data.misc.map((line) => ({
            id: line.id,
            productId: product.id,
            name: line.name,
            amountPerPiece: line.amountPerPiece,
            isActive: true
          }))
        });
      }
      await writeAudit(tx, {
        action: "UPDATE",
        entity: "ProductMiscCost",
        entityId: product.id,
        before: existing?.miscCosts,
        after: data.misc
      });

      return product.id;
    });
    if (typeof productId !== "string") return productId;

    revalidatePath("/costing");
    revalidatePath(`/costing/products/${productId}`);
    revalidatePath("/products");
    revalidatePath(`/products/${productId}`);
    return { success: data.id ? "Product costing saved." : "Product costing added." };
  } catch (error) {
    logServerError("costing.saveProduct", error);
    return { error: "Could not save the product costing. Try again." };
  }
}

export async function addProductOpening(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = openingSchema.safeParse({
    productId: formData.get("productId"),
    date: formData.get("date"),
    quantity: formData.get("quantity"),
    unitRate: formData.get("unitRate"),
    note: formData.get("note") ?? ""
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the opening stock and try again." };

  try {
    await assertWritesAllowed();
    const date = parseDateOnly(parsed.data.date);
    const quantity = new Decimal(parsed.data.quantity);
    if (!quantity.eq(quantity.trunc()) || quantity.lte(0)) {
      return { error: "Opening pieces must be a whole number greater than zero." };
    }

    const result: ActionState = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: parsed.data.productId } });
      if (!product) return { error: "That product does not exist." };
      const adjustment = await tx.stockAdjustment.create({
        data: {
          date,
          productId: product.id,
          change: quantity,
          unitRate: parsed.data.unitRate,
          reason: "OPENING",
          note: parsed.data.note || null
        }
      });
      await applyMovements(tx, [{
        productId: product.id,
        change: quantity,
        date,
        reason: "ADJUSTMENT",
        refType: "ADJUSTMENT",
        refId: adjustment.id
      }]);
      await writeAudit(tx, { action: "CREATE", entity: "ProductOpeningStock", entityId: adjustment.id, after: adjustment });
      return { success: "Product opening stock saved." };
    });
    if (result.success) {
      revalidateCosting(parsed.data.productId);
      revalidatePath("/adjustments");
      revalidatePath("/stock-ledger");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    if (error instanceof StockError) return { error: error.message };
    logServerError("costing.addOpening", error);
    return { error: "Could not save the opening stock. Try again." };
  }
}

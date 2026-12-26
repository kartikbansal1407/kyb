"use server";

import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { logServerError } from "@/lib/logger";
import { decimalSchema, gstRateSchema, uuidSchema } from "@/lib/schemas";

const fields = {
  name: z.string().trim().min(1, "Name is required.").max(200),
  color: z.string().trim().min(1, "Colour is required.").max(100),
  sellingPrice: decimalSchema({ places: 2, max: "1000000", label: "Selling price" }),
  pieceRate: decimalSchema({ places: 2, max: "10000", label: "Piece rate" }),
  hsnCode: z.string().trim().min(1, "HSN code is required.").max(20),
  gstRate: gstRateSchema
};

const createSchema = z.object(fields).strict();
const updateSchema = z.object({ id: uuidSchema, ...fields }).strict();
const activeSchema = z.object({
  id: uuidSchema,
  active: z.enum(["true", "false"])
}).strict();

const recipeLineSchema = z.object({
  materialId: uuidSchema,
  qtyPerPiece: decimalSchema({ places: 4, max: "10000", label: "Quantity per piece" }),
  wastagePercent: decimalSchema({ places: 2, max: "100", label: "Wastage %", allowZero: true })
}).strict();

const recipeSchema = z.object({
  id: uuidSchema,
  recipe: z.array(recipeLineSchema).max(100)
}).strict();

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

function readFields(formData: FormData) {
  return {
    name: formData.get("name"),
    color: formData.get("color"),
    sellingPrice: formData.get("sellingPrice"),
    pieceRate: formData.get("pieceRate"),
    hsnCode: formData.get("hsnCode"),
    gstRate: formData.get("gstRate")
  };
}

export async function createProduct(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = createSchema.safeParse(readFields(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields and try again." };

  try {
    await assertWritesAllowed();
    await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          name: parsed.data.name,
          color: parsed.data.color,
          sellingPrice: parsed.data.sellingPrice,
          pieceRate: parsed.data.pieceRate,
          hsnCode: parsed.data.hsnCode,
          gstRate: parsed.data.gstRate
        }
      });
      await writeAudit(tx, { action: "CREATE", entity: "Product", entityId: created.id, after: created });
    });
    revalidatePath("/products");
    return { success: "Product added." };
  } catch (error) {
    logServerError("products.create", error);
    return { error: "Could not add the product. Try again." };
  }
}

export async function updateProduct(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = updateSchema.safeParse({ id: formData.get("id"), ...readFields(formData) });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields and try again." };

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.product.findUnique({ where: { id: parsed.data.id } });
      if (!before) return { error: "That product no longer exists." };
      const after = await tx.product.update({
        where: { id: parsed.data.id },
        data: {
          name: parsed.data.name,
          color: parsed.data.color,
          sellingPrice: parsed.data.sellingPrice,
          pieceRate: parsed.data.pieceRate,
          hsnCode: parsed.data.hsnCode,
          gstRate: parsed.data.gstRate
        }
      });
      await writeAudit(tx, { action: "UPDATE", entity: "Product", entityId: after.id, before, after });
      return { success: "Product saved." as string, error: undefined };
    });
    revalidatePath("/products");
    revalidatePath(`/products/${parsed.data.id}`);
    return result;
  } catch (error) {
    logServerError("products.update", error);
    return { error: "Could not save the product. Try again." };
  }
}

export async function setProductActive(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = activeSchema.safeParse({
    id: formData.get("id"),
    active: formData.get("active")
  });
  if (!parsed.success) return { error: "Invalid request." };
  const active = parsed.data.active === "true";

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.product.findUnique({ where: { id: parsed.data.id } });
      if (!before) return { error: "That product no longer exists." };
      const after = await tx.product.update({
        where: { id: parsed.data.id },
        data: { isActive: active }
      });
      await writeAudit(tx, {
        action: active ? "RESTORE" : "ARCHIVE",
        entity: "Product",
        entityId: after.id,
        before,
        after
      });
      return { success: active ? "Product reactivated." : "Product archived." as string };
    });
    revalidatePath("/products");
    revalidatePath(`/products/${parsed.data.id}`);
    return result;
  } catch (error) {
    logServerError("products.setActive", error);
    return { error: "Could not update the product. Try again." };
  }
}


export async function saveRecipe(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = recipeSchema.safeParse(parsePayload(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the recipe and try again." };
  const data = parsed.data;
  const seen = new Set<string>();
  for (const line of data.recipe) {
    if (seen.has(line.materialId)) return { error: "Each raw material can appear only once in a recipe." };
    seen.add(line.materialId);
  }

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.product.findUnique({
        where: { id: data.id },
        include: { recipe: { include: { material: true } } }
      });
      if (!before) return { error: "That product no longer exists." };
      const materials = await tx.rawMaterial.findMany({ where: { id: { in: [...seen] } } });
      const materialMap = new Map(materials.map((material) => [material.id, material]));
      for (const line of data.recipe) {
        const material = materialMap.get(line.materialId);
        if (!material) return { error: "One of the selected raw materials no longer exists." };
        if (material.unit === "PIECE" && !new Decimal(line.qtyPerPiece).eq(new Decimal(line.qtyPerPiece).trunc())) {
          return { error: `${material.name}: quantity per piece must be a whole number for PIECE materials.` };
        }
      }

      await tx.productMaterial.deleteMany({ where: { productId: data.id } });
      if (data.recipe.length > 0) {
        await tx.productMaterial.createMany({
          data: data.recipe.map((line) => ({
            productId: data.id,
            materialId: line.materialId,
            qtyPerPiece: line.qtyPerPiece,
            wastagePercent: line.wastagePercent
          }))
        });
      }
      const after = await tx.product.findUnique({
        where: { id: data.id },
        include: { recipe: { include: { material: true } } }
      });
      await writeAudit(tx, { action: "UPDATE", entity: "ProductRecipe", entityId: data.id, before, after });
      return { success: "Recipe saved." as string, error: undefined };
    });
    revalidatePath("/products");
    revalidatePath(`/products/${data.id}`);
    revalidatePath("/costing");
    revalidatePath(`/costing/products/${data.id}`);
    return result;
  } catch (error) {
    logServerError("products.saveRecipe", error);
    return { error: "Could not save the recipe. Try again." };
  }
}

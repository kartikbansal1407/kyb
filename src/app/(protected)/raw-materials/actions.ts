"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { logServerError } from "@/lib/logger";
import { recipeArchiveConflict } from "@/lib/costing-logic";
import { dateOnlySchema, decimalSchema, gstRateSchema, uuidSchema } from "@/lib/schemas";

const unitSchema = z.enum(["KG", "METRE", "PIECE"]);
const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200),
  unit: unitSchema,
  price: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : val),
    z.nullable(
      decimalSchema({ places: 2, max: "1000000", label: "Default price", allowZero: true })
    )
  )
}).strict();
const updateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1, "Name is required.").max(200),
  unit: unitSchema,
  price: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : val),
    z.nullable(
      decimalSchema({ places: 2, max: "1000000", label: "Default price", allowZero: true })
    )
  )
}).strict();
const activeSchema = z.object({
  id: z.string().uuid(),
  active: z.enum(["true", "false"])
}).strict();

interface ActionState {
  error?: string;
  success?: string;
}

export async function createMaterial(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = createSchema.safeParse({
    name: formData.get("name"),
    unit: formData.get("unit"),
    price: formData.get("price")
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields and try again." };

  try {
    await assertWritesAllowed();
    await prisma.$transaction(async (tx) => {
      const created = await tx.rawMaterial.create({ data: parsed.data });
      await writeAudit(tx, { action: "CREATE", entity: "RawMaterial", entityId: created.id, after: created });
    });
    revalidatePath("/raw-materials");
    return { success: "Raw material added." };
  } catch (error) {
    logServerError("raw-materials.create", error);
    return { error: "Could not add the raw material. Try again." };
  }
}

export async function updateMaterial(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = updateSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    unit: formData.get("unit"),
    price: formData.get("price")
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields and try again." };

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.rawMaterial.findUnique({ where: { id: parsed.data.id } });
      if (!before) return { error: "That raw material no longer exists." };
      if (before.unit !== parsed.data.unit) {
        const movementCount = await tx.stockMovement.count({ where: { materialId: parsed.data.id } });
        if (movementCount > 0) {
          return { error: "The unit cannot be changed once the material has any stock movement." };
        }
      }
      const after = await tx.rawMaterial.update({
        where: { id: parsed.data.id },
        data: {
          name: parsed.data.name,
          unit: parsed.data.unit,
          price: parsed.data.price === null ? null : parsed.data.price
        }
      });
      await writeAudit(tx, { action: "UPDATE", entity: "RawMaterial", entityId: after.id, before, after });
      return { success: "Raw material saved." as string, error: undefined };
    });
    revalidatePath("/raw-materials");
    revalidatePath(`/raw-materials/${parsed.data.id}`);
    return result;
  } catch (error) {
    logServerError("raw-materials.update", error);
    return { error: "Could not save the raw material. Try again." };
  }
}

export async function setMaterialActive(_previousState: ActionState, formData: FormData): Promise<ActionState> {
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
      const before = await tx.rawMaterial.findUnique({ where: { id: parsed.data.id } });
      if (!before) return { error: "That raw material no longer exists." };
      if (!active) {
        const usages = await tx.productMaterial.findMany({
          where: { materialId: parsed.data.id, product: { isActive: true } },
          include: { product: { select: { name: true, color: true } } }
        });
        const conflict = recipeArchiveConflict(usages.map((usage) => usage.product));
        if (conflict) return { error: conflict };
      }
      const after = await tx.rawMaterial.update({
        where: { id: parsed.data.id },
        data: { isActive: active }
      });
      await writeAudit(tx, {
        action: active ? "RESTORE" : "ARCHIVE",
        entity: "RawMaterial",
        entityId: after.id,
        before,
        after
      });
      return { success: active ? "Raw material reactivated." : "Raw material archived." as string };
    });
    revalidatePath("/raw-materials");
    revalidatePath(`/raw-materials/${parsed.data.id}`);
    return result;
  } catch (error) {
    logServerError("raw-materials.setActive", error);
    return { error: "Could not update the raw material. Try again." };
  }
}

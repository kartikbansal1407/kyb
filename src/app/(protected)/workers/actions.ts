"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { logServerError } from "@/lib/logger";
import { uuidSchema } from "@/lib/schemas";

const createSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(200)
}).strict();
const updateSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, "Name is required.").max(200)
}).strict();
const activeSchema = z.object({
  id: uuidSchema,
  active: z.enum(["true", "false"])
}).strict();

interface ActionState {
  error?: string;
  success?: string;
}

export async function createWorker(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = createSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the name and try again." };

  try {
    await assertWritesAllowed();
    await prisma.$transaction(async (tx) => {
      const created = await tx.worker.create({ data: parsed.data });
      await writeAudit(tx, { action: "CREATE", entity: "Worker", entityId: created.id, after: created });
    });
    revalidatePath("/workers");
    revalidatePath("/labour");
    return { success: "Worker added." };
  } catch (error) {
    logServerError("workers.create", error);
    return { error: "Could not add the worker. Try again." };
  }
}

export async function updateWorker(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = updateSchema.safeParse({ id: formData.get("id"), name: formData.get("name") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the name and try again." };

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.worker.findUnique({ where: { id: parsed.data.id } });
      if (!before) return { error: "That worker no longer exists." };
      const after = await tx.worker.update({ where: { id: before.id }, data: { name: parsed.data.name } });
      await writeAudit(tx, { action: "UPDATE", entity: "Worker", entityId: after.id, before, after });
      return { success: "Worker saved." as string, error: undefined };
    });
    revalidatePath("/workers");
    revalidatePath(`/workers/${parsed.data.id}`);
    revalidatePath("/labour");
    return result;
  } catch (error) {
    logServerError("workers.update", error);
    return { error: "Could not save the worker. Try again." };
  }
}

export async function setWorkerActive(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = activeSchema.safeParse({ id: formData.get("id"), active: formData.get("active") });
  if (!parsed.success) return { error: "Invalid request." };
  const active = parsed.data.active === "true";

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.worker.findUnique({ where: { id: parsed.data.id } });
      if (!before) return { error: "That worker no longer exists." };
      const after = await tx.worker.update({ where: { id: before.id }, data: { isActive: active } });
      await writeAudit(tx, {
        action: active ? "RESTORE" : "ARCHIVE",
        entity: "Worker",
        entityId: after.id,
        before,
        after
      });
      return { success: active ? "Worker reactivated." : "Worker archived." as string };
    });
    revalidatePath("/workers");
    revalidatePath(`/workers/${parsed.data.id}`);
    revalidatePath("/labour");
    return result;
  } catch (error) {
    logServerError("workers.setActive", error);
    return { error: "Could not update the worker. Try again." };
  }
}

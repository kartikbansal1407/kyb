"use server";

import Decimal from "decimal.js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { logServerError } from "@/lib/logger";
import { dateOnlySchema, decimalSchema, uuidSchema } from "@/lib/schemas";
import { isLabourPeriodBoundary, parseDateOnly } from "@/lib/dates";
import { checkLabourPayment, computePeriodDue } from "@/lib/labour-logic";

const paySchema = z.object({
  workerId: uuidSchema,
  periodStart: dateOnlySchema,
  periodEnd: dateOnlySchema,
  amount: decimalSchema({ places: 2, max: "10000000", label: "Amount" })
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

function decimalOf(value: unknown): Decimal {
  return new Decimal(value === null || value === undefined ? 0 : String(value));
}

export async function payLabour(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = paySchema.safeParse(parsePayload(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the payment and try again." };
  const data = parsed.data;

  try {
    await assertWritesAllowed();
    const start = parseDateOnly(data.periodStart);
    const end = parseDateOnly(data.periodEnd);
    if (!isLabourPeriodBoundary(start, end)) return { error: "Choose a valid labour period." };

    const result: ActionState = await prisma.$transaction(async (tx) => {
      const worker = await tx.worker.findUnique({ where: { id: data.workerId } });
      if (!worker) return { error: "Choose a worker." };
      const [earned, paid] = await Promise.all([
        tx.productionBatch.aggregate({
          where: { workerId: data.workerId, deletedAt: null, date: { gte: start, lte: end } },
          _sum: { labourCost: true }
        }),
        tx.labourPayment.aggregate({
          where: { workerId: data.workerId, periodStart: start, periodEnd: end, deletedAt: null },
          _sum: { amount: true }
        })
      ]);
      const due = computePeriodDue(
        decimalOf(earned._sum.labourCost),
        decimalOf(paid._sum.amount)
      );
      const check = checkLabourPayment(new Decimal(data.amount), due);
      if (!check.ok) return { error: check.error };

      const created = await tx.labourPayment.create({
        data: {
          workerId: data.workerId,
          periodStart: start,
          periodEnd: end,
          amount: data.amount
        }
      });
      await writeAudit(tx, { action: "CREATE", entity: "LabourPayment", entityId: created.id, after: created });
      return { success: "Labour payment saved." };
    });

    if (result.success) {
      revalidatePath("/labour");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    logServerError("labour.pay", error);
    return { error: "Could not save the labour payment. Try again." };
  }
}

export async function deleteLabourPayment(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.labourPayment.findUnique({ where: { id: parsed.data.id } });
      if (!before || before.deletedAt) return { error: "That labour payment is not available." };
      const after = await tx.labourPayment.update({
        where: { id: before.id },
        data: { deletedAt: new Date() }
      });
      await writeAudit(tx, { action: "DELETE", entity: "LabourPayment", entityId: before.id, before, after });
      return { success: "Labour payment deleted." };
    });
    if (result.success) {
      revalidatePath("/labour");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    logServerError("labour.delete", error);
    return { error: "Could not delete the labour payment. Try again." };
  }
}

export async function restoreLabourPayment(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.labourPayment.findUnique({ where: { id: parsed.data.id } });
      if (!before || !before.deletedAt) return { error: "That labour payment is not deleted." };
      const after = await tx.labourPayment.update({
        where: { id: before.id },
        data: { deletedAt: null }
      });
      await writeAudit(tx, { action: "RESTORE", entity: "LabourPayment", entityId: before.id, before, after });
      return { success: "Labour payment restored." };
    });
    if (result.success) {
      revalidatePath("/labour");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    logServerError("labour.restore", error);
    return { error: "Could not restore the labour payment. Try again." };
  }
}

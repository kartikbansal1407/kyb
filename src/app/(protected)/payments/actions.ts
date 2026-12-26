"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { logServerError } from "@/lib/logger";
import { dateOnlySchema, decimalSchema, uuidSchema } from "@/lib/schemas";
import { parseDateOnly } from "@/lib/dates";
import { isPaymentDirectionAllowed } from "@/lib/party-logic";

const paymentSchema = z.object({
  id: uuidSchema.optional(),
  partyId: uuidSchema,
  date: dateOnlySchema,
  amount: decimalSchema({ places: 2, max: "10000000", label: "Amount" }),
  direction: z.enum(["IN", "OUT"]),
  bucket: z.enum(["GST", "NON_GST"]),
  isRefund: z.boolean(),
  note: z.string().trim().max(500)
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

export async function savePayment(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = paymentSchema.safeParse(parsePayload(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the payment and try again." };
  const data = parsed.data;

  try {
    await assertWritesAllowed();
    const party = await prisma.party.findUnique({ where: { id: data.partyId } });
    if (!party) return { error: "Choose a party." };
    if (!isPaymentDirectionAllowed(party.type, data.direction, data.isRefund)) {
      return {
        error: party.type === "CUSTOMER"
          ? "A customer payment normally comes IN. Tick Refund for a payment going OUT."
          : "A supplier payment normally goes OUT. Tick Refund for a payment coming IN."
      };
    }

    const date = parseDateOnly(data.date);
    const note = data.note ? data.note : null;

    const result: ActionState = await prisma.$transaction(async (tx) => {
      if (data.id) {
        const before = await tx.payment.findUnique({ where: { id: data.id } });
        if (!before || before.deletedAt) return { error: "That payment is not available." };
        const after = await tx.payment.update({
          where: { id: before.id },
          data: {
            partyId: data.partyId,
            date,
            amount: data.amount,
            direction: data.direction,
            bucket: data.bucket,
            isRefund: data.isRefund,
            note
          }
        });
        await writeAudit(tx, { action: "UPDATE", entity: "Payment", entityId: after.id, before, after });
        return { success: "Payment saved." };
      }

      const created = await tx.payment.create({
        data: {
          partyId: data.partyId,
          date,
          amount: data.amount,
          direction: data.direction,
          bucket: data.bucket,
          isRefund: data.isRefund,
          note
        }
      });
      await writeAudit(tx, { action: "CREATE", entity: "Payment", entityId: created.id, after: created });
      return { success: "Payment saved." };
    });

    if (result.success) {
      revalidatePath("/payments");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    logServerError("payments.save", error);
    return { error: "Could not save the payment. Try again." };
  }
}

export async function deletePayment(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.payment.findUnique({ where: { id: parsed.data.id } });
      if (!before || before.deletedAt) return { error: "That payment is not available." };
      const after = await tx.payment.update({
        where: { id: before.id },
        data: { deletedAt: new Date() }
      });
      await writeAudit(tx, { action: "DELETE", entity: "Payment", entityId: before.id, before, after });
      return { success: "Payment deleted." };
    });
    if (result.success) {
      revalidatePath("/payments");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    logServerError("payments.delete", error);
    return { error: "Could not delete the payment. Try again." };
  }
}

export async function restorePayment(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid request." };

  try {
    await assertWritesAllowed();
    const result: ActionState = await prisma.$transaction(async (tx) => {
      const before = await tx.payment.findUnique({ where: { id: parsed.data.id } });
      if (!before || !before.deletedAt) return { error: "That payment is not deleted." };
      const after = await tx.payment.update({
        where: { id: before.id },
        data: { deletedAt: null }
      });
      await writeAudit(tx, { action: "RESTORE", entity: "Payment", entityId: before.id, before, after });
      return { success: "Payment restored." };
    });
    if (result.success) {
      revalidatePath("/payments");
      revalidatePath("/dashboard");
    }
    return result;
  } catch (error) {
    logServerError("payments.restore", error);
    return { error: "Could not restore the payment. Try again." };
  }
}

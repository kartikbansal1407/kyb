"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { logServerError } from "@/lib/logger";
import { dateOnlySchema, decimalSchema, uuidSchema } from "@/lib/schemas";
import { normalizeGstin, normalizePartyName } from "@/lib/party-logic";
import { parseDateOnly } from "@/lib/dates";

const fields = {
  name: z.string().trim().min(1, "Name is required.").max(200),
  phone: z.string().trim().min(1, "Phone is required.").max(30),
  gstin: z.string().trim().max(50),
  address: z.string().trim().min(1, "Address is required.").max(1000),
  state: z.string().trim().min(1, "State is required.").max(100),
  openingBalanceGst: decimalSchema({ places: 2, max: "10000000", label: "Opening GST balance", allowZero: true }),
  openingBalanceNonGst: decimalSchema({ places: 2, max: "10000000", label: "Opening non-GST balance", allowZero: true }),
  openingBalanceSide: z.enum(["THEY_OWE_ME", "I_OWE_THEM"]),
  openingBalanceDate: dateOnlySchema
};

const createSchema = z.object({ type: z.enum(["SUPPLIER", "CUSTOMER"]), ...fields }).strict();
const updateSchema = z.object({ id: uuidSchema, ...fields }).strict();
const activeSchema = z.object({
  id: uuidSchema,
  active: z.enum(["true", "false"])
}).strict();

interface ActionState {
  error?: string;
  success?: string;
}

function readFields(formData: FormData) {
  return {
    name: formData.get("name"),
    phone: formData.get("phone"),
    gstin: formData.get("gstin"),
    address: formData.get("address"),
    state: formData.get("state"),
    openingBalanceGst: formData.get("openingBalanceGst"),
    openingBalanceNonGst: formData.get("openingBalanceNonGst"),
    openingBalanceSide: formData.get("openingBalanceSide"),
    openingBalanceDate: formData.get("openingBalanceDate")
  };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

export async function createParty(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = createSchema.safeParse({ type: formData.get("type"), ...readFields(formData) });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields and try again." };
  const data = parsed.data;
  const nameNormalized = normalizePartyName(data.name);

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const duplicate = await tx.party.findFirst({ where: { type: data.type, nameNormalized } });
      if (duplicate) return { error: `A ${data.type.toLowerCase()} with this name already exists.` };
      const created = await tx.party.create({
        data: {
          type: data.type,
          name: data.name,
          nameNormalized,
          phone: data.phone,
          gstin: normalizeGstin(data.gstin),
          address: data.address,
          state: data.state,
          openingBalanceGst: data.openingBalanceGst,
          openingBalanceNonGst: data.openingBalanceNonGst,
          openingBalanceSide: data.openingBalanceSide,
          openingBalanceDate: parseDateOnly(data.openingBalanceDate)
        }
      });
      await writeAudit(tx, { action: "CREATE", entity: "Party", entityId: created.id, after: created });
      return { success: "Party added." as string, error: undefined };
    });
    if (result.success) revalidatePath("/parties");
    return result;
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "A party with this name already exists for this type." };
    logServerError("parties.create", error);
    return { error: "Could not add the party. Try again." };
  }
}

export async function updateParty(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = updateSchema.safeParse({ id: formData.get("id"), ...readFields(formData) });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields and try again." };
  const data = parsed.data;
  const nameNormalized = normalizePartyName(data.name);

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.party.findUnique({ where: { id: data.id } });
      if (!before) return { error: "That party no longer exists." };
      const duplicate = await tx.party.findFirst({
        where: { type: before.type, nameNormalized, id: { not: before.id } }
      });
      if (duplicate) return { error: `A ${before.type.toLowerCase()} with this name already exists.` };
      const after = await tx.party.update({
        where: { id: before.id },
        data: {
          name: data.name,
          nameNormalized,
          phone: data.phone,
          gstin: normalizeGstin(data.gstin),
          address: data.address,
          state: data.state,
          openingBalanceGst: data.openingBalanceGst,
          openingBalanceNonGst: data.openingBalanceNonGst,
          openingBalanceSide: data.openingBalanceSide,
          openingBalanceDate: parseDateOnly(data.openingBalanceDate)
        }
      });
      await writeAudit(tx, { action: "UPDATE", entity: "Party", entityId: after.id, before, after });
      return { success: "Party saved." as string, error: undefined };
    });
    if (result.success) {
      revalidatePath("/parties");
      revalidatePath(`/parties/${data.id}`);
    }
    return result;
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "A party with this name already exists for this type." };
    logServerError("parties.update", error);
    return { error: "Could not save the party. Try again." };
  }
}

export async function setPartyActive(_previousState: ActionState, formData: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = activeSchema.safeParse({ id: formData.get("id"), active: formData.get("active") });
  if (!parsed.success) return { error: "Invalid request." };
  const active = parsed.data.active === "true";

  try {
    await assertWritesAllowed();
    const result = await prisma.$transaction(async (tx) => {
      const before = await tx.party.findUnique({ where: { id: parsed.data.id } });
      if (!before) return { error: "That party no longer exists." };
      const after = await tx.party.update({ where: { id: before.id }, data: { isActive: active } });
      await writeAudit(tx, {
        action: active ? "RESTORE" : "ARCHIVE",
        entity: "Party",
        entityId: after.id,
        before,
        after
      });
      return { success: active ? "Party reactivated." : "Party archived." as string };
    });
    if (result.success) {
      revalidatePath("/parties");
      revalidatePath(`/parties/${parsed.data.id}`);
    }
    return result;
  } catch (error) {
    logServerError("parties.setActive", error);
    return { error: "Could not update the party. Try again." };
  }
}

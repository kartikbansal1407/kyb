"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession, createSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/session";
import { hashPassword, verifyPassword, PASSWORD_MIN_LENGTH } from "@/lib/password";
import { writeAudit } from "@/lib/audit";
import { assertWritesAllowed } from "@/lib/write-guard";
import { requestBackup, requestExport } from "@/lib/requests";
import { logServerError } from "@/lib/logger";

const businessSchema = z.object({
  businessName: z.string().trim().min(1, "Business name is required.").max(200),
  address: z.string().trim().max(1000),
  gstin: z.string().trim().max(20),
  state: z.string().trim().min(1, "State is required.").max(100),
  invoicePrefix: z.string().trim().min(1, "Invoice prefix is required.").max(20)
}).strict();

const passwordSchema = z.object({
  currentPassword: z.string().min(1).max(1024),
  newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(1024),
  confirmPassword: z.string().min(PASSWORD_MIN_LENGTH).max(1024)
}).strict();

const deleteConfirmSchema = z.string().refine(
  (value) => value === "DELETE ALL DATA",
  { message: 'Type "DELETE ALL DATA" to confirm.' }
);

interface SettingsActionState {
  error?: string;
  success?: string;
}

export async function updateBusinessDetails(
  _previousState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  await requireSession();
  const parsed = businessSchema.safeParse({
    businessName: formData.get("businessName"),
    address: formData.get("address") ?? "",
    gstin: formData.get("gstin") ?? "",
    state: formData.get("state"),
    invoicePrefix: formData.get("invoicePrefix")
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the business details and try again." };
  }

  try {
    await assertWritesAllowed();
    const data = parsed.data;
    await prisma.$transaction(async (tx) => {
      const before = await tx.settings.findUnique({ where: { id: 1 } });
      const after = await tx.settings.upsert({
        where: { id: 1 },
        create: { id: 1, ...data },
        update: data
      });
      await writeAudit(tx, {
        action: "UPDATE",
        entity: "Settings",
        entityId: "1",
        before,
        after
      });
    });
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    return { success: "Business details saved." };
  } catch (error) {
    logServerError("settings.updateBusinessDetails", error);
    return { error: "Could not save business details. " + storageMessage(error) };
  }
}

export async function changePassword(
  _previousState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  await requireSession();
  const parsed = passwordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword")
  });
  if (!parsed.success) {
    return { error: `The new password must be at least ${PASSWORD_MIN_LENGTH} characters.` };
  }
  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    return { error: "The new passwords do not match." };
  }

  try {
    const authState = await prisma.authState.findUnique({ where: { id: 1 } });
    if (!authState) return { error: "KYB is not set up yet." };
    const valid = await verifyPassword(authState.passwordHash, parsed.data.currentPassword);
    if (!valid) return { error: "The current password is incorrect." };

    const newHash = await hashPassword(parsed.data.newPassword);
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.authState.update({
        where: { id: 1 },
        data: { passwordHash: newHash, sessionVersion: { increment: 1 } }
      });
      await writeAudit(tx, {
        action: "UPDATE",
        entity: "AuthState",
        entityId: "1",
        after: { sessionVersion: next.sessionVersion }
      });
      return next;
    });

    // Keep this browser signed in while invalidating every other session.
    (await cookies()).set(SESSION_COOKIE, await createSession(updated.sessionVersion), sessionCookieOptions);
    revalidatePath("/settings");
    return { success: "Password changed. Every other browser session has been logged out." };
  } catch (error) {
    logServerError("settings.changePassword", error);
    return { error: "Could not change the password. Try again." };
  }
}

export async function logoutAllAction(): Promise<void> {
  await requireSession();
  await prisma.$transaction(async (tx) => {
    const updated = await tx.authState.update({
      where: { id: 1 },
      data: { sessionVersion: { increment: 1 } }
    });
    await writeAudit(tx, {
      action: "LOGOUT_ALL",
      entity: "AuthState",
      entityId: "1",
      after: { sessionVersion: updated.sessionVersion }
    });
  });
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function requestBackupAction(): Promise<void> {
  await requireSession();
  try {
    await requestBackup();
  } catch (error) {
    logServerError("settings.requestBackup", error);
  }
  revalidatePath("/settings");
}

export async function requestExportAction(): Promise<void> {
  await requireSession();
  try {
    await requestExport();
  } catch (error) {
    logServerError("settings.requestExport", error);
  }
  revalidatePath("/settings");
}

export async function deleteAllDataAction(
  _previousState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  await requireSession();
  const parsed = deleteConfirmSchema.safeParse(formData.get("confirm"));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Type "DELETE ALL DATA" to confirm.' };
  }

  try {
    await assertWritesAllowed();
    await prisma.$transaction(async (tx) => {
      await tx.saleItem.deleteMany();
      await tx.purchaseItem.deleteMany();
      await tx.batchMaterial.deleteMany();
      await tx.stockMovement.deleteMany();
      await tx.stockAdjustment.deleteMany();
      await tx.productMaterial.deleteMany();
      await tx.productMiscCost.deleteMany();
      await tx.batchMiscCost.deleteMany();
      await tx.productionBatch.deleteMany();
      await tx.sale.deleteMany();
      await tx.purchase.deleteMany();
      await tx.payment.deleteMany();
      await tx.labourPayment.deleteMany();
      await tx.rawMaterial.deleteMany();
      await tx.product.deleteMany();
      await tx.party.deleteMany();
      await tx.worker.deleteMany();
      await tx.settings.deleteMany();
      await tx.invoiceCounter.deleteMany();
      await writeAudit(tx, {
        action: "DELETE",
        entity: "AllData",
        entityId: "all"
      });
    });
    await deleteBackupAndExportFiles();
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    return { success: "All business data and backups have been deleted." };
  } catch (error) {
    logServerError("settings.deleteAllData", error);
    return { error: "Could not delete all data. Try again." };
  }
}

async function deleteBackupAndExportFiles(): Promise<void> {
  const dirs = new Set<string>();
  dirs.add(process.env.KYB_BACKUPS_DIR ?? "/kyb/backups");
  const copyDir = process.env.KYB_BACKUP_COPY_DIR;
  if (copyDir) dirs.add(copyDir);
  dirs.add(process.env.KYB_EXPORTS_DIR ?? "/kyb/exports");

  for (const dir of dirs) {
    let entries: string[];
    try {
      entries = await readdir(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      await rm(join(dir, name), { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

function storageMessage(error: unknown): string {
  return error instanceof Error && error.message.startsWith("KYB storage is critically low")
    ? error.message
    : "";
}

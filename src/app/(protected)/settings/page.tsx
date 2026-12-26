import { access, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { getDataSafetyStatus } from "@/lib/backup-status";
import { formatGigabytes } from "@/lib/disk";
import { BusinessForm } from "./business-form";
import { PasswordForm } from "./password-form";
import { logoutAllAction, requestBackupAction, requestExportAction, deleteAllDataAction } from "./actions";
import { Card, CardHead } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DeleteDataForm } from "./delete-data-form";
import { SectionHead } from "@/components/ui/section";

export const dynamic = "force-dynamic";

interface BackupRow {
  name: string;
  size: number;
  modifiedAt: string;
  checkPassed: boolean;
}

async function listBackups(): Promise<BackupRow[]> {
  const dir = process.env.KYB_BACKUPS_DIR ?? "/kyb/backups";
  let entries: string[];
  try {
    entries = (await readdir(dir)).filter((name) => /^kyb-.*\.dump$/.test(name)).sort().reverse();
  } catch {
    return [];
  }
  const rows: BackupRow[] = [];
  for (const name of entries.slice(0, 20)) {
    const file = join(dir, name);
    try {
      const info = await stat(file);
      const [hasSha, hasManifest] = await Promise.all([
        access(`${file}.sha256`).then(() => true, () => false),
        access(`${file}.manifest.json`).then(() => true, () => false)
      ]);
      rows.push({
        name,
        size: info.size,
        modifiedAt: new Date(info.mtimeMs).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        checkPassed: hasSha && hasManifest
      });
    } catch {
      // skip unreadable files
    }
  }
  return rows;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default async function SettingsPage() {
  await requireSession();
  const [settings, safety, backups] = await Promise.all([
    prisma.settings.findUnique({ where: { id: 1 } }),
    getDataSafetyStatus(),
    listBackups()
  ]);

  const initial = {
    businessName: settings?.businessName ?? "",
    address: settings?.address ?? "",
    gstin: settings?.gstin ?? "",
    state: settings?.state ?? "",
    invoicePrefix: settings?.invoicePrefix ?? "KYB"
  };
  const copyFolder = process.env.KYB_BACKUP_COPY_DIR?.trim() || "Not configured";

  return (
    <main className="page">
      <SectionHead title="Settings" desc="Manage your business details, security, backups and data." />

      <section className="section">
        <CardHead title="Business details" desc="Shown on printed GST invoices and bills." />
        <div className="mt-3">
          <BusinessForm initial={initial} />
        </div>
      </section>

      <section className="section">
        <CardHead title="Security" desc="Changing the password signs out every other browser session." />
        <div className="mt-3">
          <PasswordForm />
        </div>
        <div className="mt-6 border-t border-border pt-4">
          <form action={logoutAllAction}>
            <Button variant="danger" type="submit" className="w-full">
              Log out all devices
            </Button>
          </form>
        </div>
      </section>

      <section className="section">
        <CardHead title="Backups" />
        <dl className="mt-3 grid gap-2 text-sm">
          <div className="flex justify-between border-b border-border pb-2">
            <dt className="small text-muted-foreground">Backup copy folder in use</dt>
            <dd className="font-medium break-all text-foreground">{copyFolder}</dd>
          </div>
          <div className="flex justify-between border-b border-border pb-2">
            <dt className="small text-muted-foreground">Last verified backup</dt>
            <dd className="font-medium text-foreground">{safety.lastBackupAt ? new Date(safety.lastBackupAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "None yet"}</dd>
          </div>
          <div className="flex justify-between border-b border-border pb-2">
            <dt className="small text-muted-foreground">Second copy</dt>
            <dd className={`font-medium ${safety.secondCopySucceeded && !safety.secondCopyMissing ? "text-success" : "text-danger"}`}>
              {safety.secondCopySucceeded && !safety.secondCopyMissing ? "Succeeded" : "Failed or not set up"}
            </dd>
          </div>
          <div className="flex justify-between border-b border-border pb-2">
            <dt className="small text-muted-foreground">Nightly restore check</dt>
            <dd className={`font-medium ${safety.restoreCheckFailed ? "text-danger" : "text-muted-foreground"}`}>
              {safety.lastRestoreCheckAt ? `${safety.restoreCheckFailed ? "Failed" : "Passed"} (${new Date(safety.lastRestoreCheckAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })})` : "Not run yet"}
            </dd>
          </div>
          <div className="flex justify-between pb-2">
            <dt className="small text-muted-foreground">Free space (database / backups)</dt>
            <dd className={`font-medium ${safety.diskLow ? "text-danger" : "text-muted-foreground"}`}>
              {formatGigabytes(safety.disk.databaseFreeBytes)} / {formatGigabytes(safety.disk.backupsFreeBytes)}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          <form action={requestBackupAction}>
            <Button variant="primary" type="submit">Back up now</Button>
          </form>
          <form action={requestExportAction}>
            <Button variant="secondary" type="submit">Export all data now</Button>
          </form>
        </div>

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recent backups</h3>
        {backups.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No backups found yet.</p>
        ) : (
          <div className="mt-2 table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>File</th>
                  <th className="right">Size</th>
                  <th>Time</th>
                  <th>Check</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((backup) => (
                  <tr key={backup.name} className="border-b border-border">
                    <td className="font-mono text-[0.75rem]">{backup.name}</td>
                    <td className="right">{formatSize(backup.size)}</td>
                    <td>{backup.modifiedAt}</td>
                    <td className={`font-medium ${backup.checkPassed ? "text-success" : "text-danger"}`}>{backup.checkPassed ? "Passed" : "Failed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="section">
        <CardHead title="Danger zone" desc="Permanently deletes all business data and backups." />
        <div className="mt-3">
          <DeleteDataForm />
        </div>
      </section>
    </main>
  );
}

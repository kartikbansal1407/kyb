import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { access, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { execFileSync } from "node:child_process";
import { get } from "node:http";
import { Client, types as pgTypes } from "pg";
import { hash } from "@node-rs/argon2";
import Decimal from "decimal.js";
import { isDeepStrictEqual } from "node:util";
import { ZipArchive } from "archiver";
import { serializeCsv } from "./csv.mjs";

const command = process.argv[2] ?? "status";
const args = process.argv.slice(3);
pgTypes.setTypeParser(1082, (value) => value);

function databaseUrl() {
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is not configured. Run kyb init-env first.");
  return value;
}

async function connect() {
  const client = new Client({ connectionString: databaseUrl() });
  await client.connect();
  return client;
}

async function confirm() {
  if (process.env.KYB_CONFIRM === "YES") return;
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await rl.question("Type YES to confirm: ");
    if (answer !== "YES") throw new Error("Cancelled.");
  } finally {
    rl.close();
  }
}

async function connectWithFallback() {
  try {
    return await connect();
  } catch (primaryError) {
    const fallbackUrl = process.env.KYB_PREVIOUS_DATABASE_URL;
    if (!fallbackUrl) throw primaryError;
    const client = new Client({ connectionString: fallbackUrl });
    await client.connect();
    return client;
  }
}

async function hiddenInput(prompt) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("A terminal is required to enter a password safely.");
  }
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve) => {
    let value = "";
    const finish = (result) => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdout.write("\n");
      resolve(result);
    };
    const onData = (chunk) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") {
          finish(null);
          process.exitCode = 130;
          return;
        }
        if (char === "\r" || char === "\n") {
          finish(value);
          return;
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
        } else if (char >= " ") {
          value += char;
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function getNewPassword() {
  const first = await hiddenInput("New password (at least 12 characters): ");
  if (first === null) throw new Error("Password entry cancelled.");
  const second = await hiddenInput("Retype password: ");
  if (first === null || first !== second) throw new Error("Passwords do not match.");
  if (first.length < 12) throw new Error("Password must contain at least 12 characters.");
  return first;
}

async function audit(client, entity, entityId = null) {
  await client.query(
    `INSERT INTO "AuditLog" ("id", "action", "entity", "entityId", "before", "after", "createdAt", "updatedAt")
     VALUES ($1, 'RECOVERY_CLI', $2, $3, NULL, NULL, NOW(), NOW())`,
    [randomUUID(), entity, entityId]
  );
}

async function status() {
  let client;
  let db = "unavailable";
  let setup = false;
  let loginWaitActive = false;
  let lastBackupAt = null;
  try {
    client = await connect();
    db = "healthy";
    const schema = await client.query(`SELECT to_regclass('"public"."AuthState"') IS NOT NULL AS ready`);
    if (schema.rows[0].ready) {
      const { rows: authRows } = await client.query(`SELECT "id" FROM "AuthState" WHERE "id" = 1`);
      setup = authRows.length === 1;
    }
    if (setup) {
      const { rows } = await client.query(`
        SELECT COALESCE((
          SELECT "createdAt" + INTERVAL '1 minute' > NOW()
          FROM "LoginAttempt"
          WHERE NOT "success"
            AND "createdAt" >= NOW() - INTERVAL '5 minutes'
            AND "createdAt" > COALESCE((SELECT MAX("createdAt") FROM "LoginAttempt" WHERE "success"), '-infinity'::timestamptz)
          ORDER BY "createdAt" DESC
          OFFSET 9 LIMIT 1
        ), false) AS active
      `);
      loginWaitActive = rows[0].active;
    }
  } catch {
    console.error("KYB status: database is unavailable.");
  } finally {
    await client?.end();
  }
  try {
    const backupStatus = JSON.parse(await readFile(
      join(process.env.KYB_BACKUPS_DIR ?? "/kyb/backups", "last-backup.json"),
      "utf8"
    ));
    if (typeof backupStatus.lastBackupAt === "string") lastBackupAt = backupStatus.lastBackupAt;
  } catch {
    lastBackupAt = null;
  }
  let app = "unavailable";
  try {
    app = await new Promise((resolve) => {
      const request = get("http://app:3000/api/health", {
        headers: { host: `localhost:${process.env.KYB_PORT ?? "8080"}` },
        signal: AbortSignal.timeout(3000)
      }, (response) => {
        response.resume();
        resolve(response.statusCode === 200 ? "healthy" : "unhealthy");
      });
      request.on("error", () => resolve("unavailable"));
    });
  } catch {
    app = "unavailable";
  }
  console.log(JSON.stringify({ setup, loginWaitActive, lastBackupAt, db, app }, null, 2));
}

async function initialize() {
  console.log("The host script creates .env and the external data volume before this command runs.");
  execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", cwd: "/app" });
  if (!process.env.KYB_BACKUP_COPY_DIR) {
    throw new Error("A second backup folder is required. Run setup from kyb.sh or kyb.ps1.");
  }
  const client = await connect();
  try {
    const existing = await client.query(`SELECT 1 FROM "AuthState" WHERE "id" = 1`);
    if (existing.rowCount) throw new Error("Setup is already complete. Use reset-password instead.");
    await configureRole(client, "kyb_app", process.env.KYB_APP_PASSWORD);
    await configureRole(client, "kyb_backup", process.env.KYB_BACKUP_PASSWORD);
    const password = await getNewPassword();
    const passwordHash = await hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO "AuthState" ("id", "passwordHash", "sessionVersion", "createdAt", "updatedAt")
       VALUES (1, $1, 0, NOW(), NOW())
       ON CONFLICT ("id") DO NOTHING`,
      [passwordHash]
    );
    await client.query(
      `INSERT INTO "Settings" ("id", "businessName", "address", "gstin", "state", "invoicePrefix", "createdAt", "updatedAt")
       VALUES (1, 'KYB', '', '', '', 'KYB', NOW(), NOW())
       ON CONFLICT ("id") DO NOTHING`
    );
    await audit(client, "setup");
    await client.query("COMMIT");
    console.log("Initial password set. Run kyb backup to verify the first backup and its second copy.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

async function configureRole(client, role, password) {
  if (!password) throw new Error(`${role} password is missing from .env.`);
  const { rows } = await client.query("SELECT format('ALTER ROLE %I LOGIN PASSWORD %L', $1::text, $2::text) AS statement", [role, password]);
  await client.query(rows[0].statement);
}

async function changePassword() {
  const password = await getNewPassword();
  const passwordHash = await hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const client = await connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE "AuthState" SET "passwordHash" = $1, "sessionVersion" = "sessionVersion" + 1, "updatedAt" = NOW()
       WHERE "id" = 1`,
      [passwordHash]
    );
    if (updated.rowCount !== 1) throw new Error("KYB has not been set up yet.");
    await audit(client, "reset-password", "1");
    await client.query("COMMIT");
    console.log("Password changed. Existing browser sessions are invalidated.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

async function unlock() {
  const client = await connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM "LoginAttempt" WHERE NOT "success"`);
    await audit(client, "unlock");
    await client.query("COMMIT");
    console.log("Login wait cleared.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

async function logoutAll() {
  const client = await connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(`UPDATE "AuthState" SET "sessionVersion" = "sessionVersion" + 1, "updatedAt" = NOW() WHERE "id" = 1`);
    if (updated.rowCount !== 1) throw new Error("KYB has not been set up yet.");
    await client.query(
      `INSERT INTO "AuditLog" ("id", "action", "entity", "entityId", "before", "after", "createdAt", "updatedAt")
       VALUES ($1, 'LOGOUT_ALL', 'AuthState', '1', NULL, NULL, NOW(), NOW())`,
      [randomUUID()]
    );
    await audit(client, "logout-all", "1");
    await client.query("COMMIT");
    console.log("All browser sessions invalidated.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

function newRolePassword(name, value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9]{32,}$/.test(value)) {
    throw new Error(`${name} must be at least 32 letters and digits. Generate it with the host script.`);
  }
  return value;
}

async function applyDbPasswords() {
  const ownerPassword = newRolePassword("KYB_NEW_OWNER_PASSWORD", process.env.KYB_NEW_OWNER_PASSWORD);
  const appPassword = newRolePassword("KYB_NEW_APP_PASSWORD", process.env.KYB_NEW_APP_PASSWORD);
  const backupPassword = newRolePassword("KYB_NEW_BACKUP_PASSWORD", process.env.KYB_NEW_BACKUP_PASSWORD);
  const client = await connectWithFallback();
  try {
    await client.query("BEGIN");
    await configureRole(client, "kyb_owner", ownerPassword);
    await configureRole(client, "kyb_app", appPassword);
    await configureRole(client, "kyb_backup", backupPassword);
    await audit(client, "reset-db-passwords");
    await client.query("COMMIT");
    console.log("Database role passwords changed.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

async function runMigrations() {
  execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit", cwd: "/app" });
  const client = await connect();
  try {
    await client.query("BEGIN");
    await audit(client, "migrations");
    await client.query("COMMIT");
    console.log("Database migrations are up to date.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

async function backup() {
  const outputDir = process.env.KYB_BACKUPS_DIR ?? "/kyb/backups";
  const backupUrl = process.env.KYB_BACKUP_DATABASE_URL;
  if (!backupUrl) throw new Error("The read-only backup database URL is not configured.");
  await mkdir(outputDir, { recursive: true });
  const file = join(outputDir, `kyb-${localBackupStamp()}.dump`);
  const partialFile = `${file}.partial`;
  const manifestFile = `${file}.manifest.json`;
  const partialManifest = `${manifestFile}.partial`;
  const manifestRowsFile = `${file}.manifest.rows`;
  const manifestTotalsFile = `${file}.manifest.totals`;
  const partialManifestRows = `${manifestRowsFile}.partial`;
  const partialManifestTotals = `${manifestTotalsFile}.partial`;
  const exporter = new Client({ connectionString: backupUrl });
  let manifestReader;
  try {
    await exporter.connect();
    await exporter.query("SELECT pg_advisory_lock(7162026, 1)");
    try {
      await access(file);
      throw new Error("A backup already exists for this minute. Wait before taking another backup.");
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("A backup already exists")) throw error;
    }
    await Promise.all([
      rm(partialFile, { force: true }),
      rm(partialManifest, { force: true }),
      rm(partialManifestRows, { force: true }),
      rm(partialManifestTotals, { force: true })
    ]);
    await exporter.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rows: snapshotRows } = await exporter.query("SELECT pg_export_snapshot() AS snapshot");
    const snapshot = snapshotRows[0].snapshot;
    if (typeof snapshot !== "string" || !/^[0-9A-Fa-f-]+$/.test(snapshot)) {
      throw new Error("PostgreSQL returned an invalid backup snapshot identifier.");
    }

    execFileSync("pg_dump", [
      "--format=custom",
      `--snapshot=${snapshot}`,
      "--file", partialFile,
      pgToolUrl(backupUrl)
    ], { stdio: "inherit" });
    execFileSync("pg_restore", ["--list", partialFile], { stdio: "ignore" });

    const snapshotSql = new Client({ connectionString: backupUrl });
    manifestReader = snapshotSql;
    await snapshotSql.connect();
    await snapshotSql.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await snapshotSql.query(`SET TRANSACTION SNAPSHOT '${snapshot}'`);
    const { rows: tables } = await snapshotSql.query(`
      SELECT schemaname, tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);
    const rowCounts = {};
    for (const { schemaname, tablename } of tables) {
      const schemaName = quoteIdentifier(schemaname);
      const tableName = quoteIdentifier(tablename);
      const count = await snapshotSql.query(`SELECT COUNT(*)::text AS count FROM ${schemaName}.${tableName}`);
      rowCounts[`${schemaname}.${tablename}`] = count.rows[0].count;
    }
    const totals = await calculateTotals(snapshotSql);
    const manifest = {
      createdAt: new Date().toISOString(),
      rowCounts,
      totals
    };
    await writeFile(partialManifest, `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
    await writeFile(
      partialManifestRows,
      `${Object.entries(rowCounts).map(([table, count]) => `${table}\t${count}`).join("\n")}\n`,
      { flag: "wx" }
    );
    await writeFile(partialManifestTotals, `${JSON.stringify(totals)}\n`, { flag: "wx" });
    await snapshotSql.query("COMMIT");
    await snapshotSql.end();
    manifestReader = undefined;

    const checksum = await sha256(partialFile);
    await rename(partialFile, file);
    await rename(partialManifest, manifestFile);
    await rename(partialManifestRows, manifestRowsFile);
    await rename(partialManifestTotals, manifestTotalsFile);
    await writeFile(`${file}.sha256`, `${checksum}  ${basename(file)}\n`, { flag: "wx" });
    await writeFile(join(outputDir, "last-backup.json"), JSON.stringify({
      lastBackupAt: new Date().toISOString(),
      verified: true,
      secondCopySucceeded: false
    }));
    await exporter.query("COMMIT");
    await exporter.end();

    const client = await connect();
    try {
      await client.query("BEGIN");
      await audit(client, "Backup", file);
      await client.query("COMMIT");
    } finally {
      await client.end();
    }
    console.log(`Verified backup created: ${file}`);
  } finally {
    if (manifestReader) {
      await manifestReader.query("ROLLBACK").catch(() => undefined);
      await manifestReader.end().catch(() => undefined);
    }
    if (!exporter.ended) {
      await exporter.query("ROLLBACK").catch(() => undefined);
      await exporter.end().catch(() => undefined);
    }
    await rm(partialFile, { force: true });
    await rm(partialManifest, { force: true });
    await rm(partialManifestRows, { force: true });
    await rm(partialManifestTotals, { force: true });
  }
}

async function deleteBackupAndExportFiles() {
  const dirs = new Set();
  dirs.add(process.env.KYB_BACKUPS_DIR ?? "/kyb/backups");
  if (process.env.KYB_BACKUP_COPY_DIR) dirs.add(process.env.KYB_BACKUP_COPY_DIR);
  dirs.add(process.env.KYB_EXPORTS_DIR ?? "/kyb/exports");
  for (const dir of dirs) {
    let entries;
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

async function deleteAllData() {
  await confirm();
  const client = await connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM "SaleItem"`);
    await client.query(`DELETE FROM "PurchaseItem"`);
    await client.query(`DELETE FROM "BatchMaterial"`);
    await client.query(`DELETE FROM "StockMovement"`);
    await client.query(`DELETE FROM "StockAdjustment"`);
    await client.query(`DELETE FROM "ProductMaterial"`);
    await client.query(`DELETE FROM "ProductMiscCost"`);
    await client.query(`DELETE FROM "BatchMiscCost"`);
    await client.query(`DELETE FROM "ProductionBatch"`);
    await client.query(`DELETE FROM "Sale"`);
    await client.query(`DELETE FROM "Purchase"`);
    await client.query(`DELETE FROM "Payment"`);
    await client.query(`DELETE FROM "LabourPayment"`);
    await client.query(`DELETE FROM "RawMaterial"`);
    await client.query(`DELETE FROM "Product"`);
    await client.query(`DELETE FROM "Party"`);
    await client.query(`DELETE FROM "Worker"`);
    await client.query(`DELETE FROM "Settings"`);
    await client.query(`DELETE FROM "InvoiceCounter"`);
    await audit(client, "AllData", "all");
    await client.query("COMMIT");
    console.log("All business data deleted.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
  await deleteBackupAndExportFiles();
  console.log("All backups and exports deleted.");
}

async function calculateTotals(client) {
  const sales = await client.query(`
    SELECT COALESCE(SUM("grandTotal"), 0)::text AS total
    FROM "Sale" WHERE "deletedAt" IS NULL
  `);
  const stock = await client.query(`
    SELECT COALESCE("materialId", "productId")::text AS item_id, SUM("change")::text AS quantity
    FROM "StockMovement"
    GROUP BY "materialId", "productId"
    ORDER BY item_id
  `);
  const partyBalances = await client.query(`
      WITH bills AS (
        SELECT "partyId",
          SUM("grandTotal") FILTER (WHERE "isGst") AS gst,
          SUM("grandTotal") FILTER (WHERE NOT "isGst") AS non_gst
        FROM "Sale" WHERE "deletedAt" IS NULL GROUP BY "partyId"
        UNION ALL
        SELECT "partyId",
          SUM("grandTotal") FILTER (WHERE "isGst") AS gst,
          SUM("grandTotal") FILTER (WHERE NOT "isGst") AS non_gst
        FROM "Purchase" WHERE "deletedAt" IS NULL GROUP BY "partyId"
      ), bill_totals AS (
        SELECT "partyId", SUM(gst) AS gst, SUM(non_gst) AS non_gst FROM bills GROUP BY "partyId"
      ), payment_totals AS (
        SELECT "partyId",
          SUM(CASE WHEN "bucket" = 'GST' THEN
            CASE WHEN ("direction" = 'IN' AND EXISTS (SELECT 1 FROM "Party" p WHERE p."id" = "Payment"."partyId" AND p."type" = 'CUSTOMER'))
              OR ("direction" = 'OUT' AND EXISTS (SELECT 1 FROM "Party" p WHERE p."id" = "Payment"."partyId" AND p."type" = 'SUPPLIER'))
            THEN "amount" ELSE -"amount" END ELSE 0 END) AS gst,
          SUM(CASE WHEN "bucket" = 'NON_GST' THEN
            CASE WHEN ("direction" = 'IN' AND EXISTS (SELECT 1 FROM "Party" p WHERE p."id" = "Payment"."partyId" AND p."type" = 'CUSTOMER'))
              OR ("direction" = 'OUT' AND EXISTS (SELECT 1 FROM "Party" p WHERE p."id" = "Payment"."partyId" AND p."type" = 'SUPPLIER'))
            THEN "amount" ELSE -"amount" END ELSE 0 END) AS non_gst
        FROM "Payment" WHERE "deletedAt" IS NULL GROUP BY "partyId"
      )
      SELECT p."id"::text AS party_id, p."openingBalanceSide" AS side,
        (CASE WHEN p."openingBalanceSide" = 'THEY_OWE_ME' THEN 1 ELSE -1 END * p."openingBalanceGst"
          + COALESCE(b.gst, 0) - COALESCE(pay.gst, 0))::text AS gst,
        (CASE WHEN p."openingBalanceSide" = 'THEY_OWE_ME' THEN 1 ELSE -1 END * p."openingBalanceNonGst"
          + COALESCE(b.non_gst, 0) - COALESCE(pay.non_gst, 0))::text AS non_gst
      FROM "Party" p
      LEFT JOIN bill_totals b ON b."partyId" = p."id"
      LEFT JOIN payment_totals pay ON pay."partyId" = p."id"
      ORDER BY p."id"
    `);
  return {
    sales: new Decimal(sales.rows[0].total).toString(),
    stock: stock.rows.map((row) => ({ itemId: row.item_id, quantity: new Decimal(row.quantity).toString() })),
    partyBalances: partyBalances.rows.map((row) => ({
      partyId: row.party_id,
      gst: new Decimal(row.gst).toString(),
      nonGst: new Decimal(row.non_gst).toString()
    }))
  };
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function localBackupStamp(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${value.year}-${value.month}-${value.day}-${value.hour}${value.minute}`;
}

async function sha256(file) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest("hex");
}

async function verifyFile(file) {
  const checksumFile = `${file}.sha256`;
  const manifestFile = `${file}.manifest.json`;
  const [checksumContents, manifestContents] = await Promise.all([
    readFile(checksumFile, "utf8"),
    readFile(manifestFile, "utf8")
  ]);
  const expected = checksumContents.trim().split(/\s+/)[0];
  const checksumName = checksumContents.trim().split(/\s+/)[1];
  if (
    !/^[a-f0-9]{64}$/i.test(expected)
    || checksumName !== basename(file)
    || expected !== await sha256(file)
  ) {
    throw new Error("Backup checksum verification failed.");
  }
  execFileSync("pg_restore", ["--list", file], { stdio: "ignore" });
  const manifest = JSON.parse(manifestContents);
  if (!manifest || typeof manifest.rowCounts !== "object" || typeof manifest.totals !== "object") {
    throw new Error("Backup manifest is invalid.");
  }
  return manifest;
}

function maintenanceUrl(databaseName) {
  const url = new URL(databaseUrl());
  url.pathname = `/${databaseName}`;
  url.searchParams.delete("schema");
  return url.toString();
}

function pgToolUrl(value) {
  const url = new URL(value);
  url.searchParams.delete("schema");
  return url.toString();
}

async function createScratchRestore(file, manifest) {
  const scratchDatabase = `kyb_restore_${Date.now()}`;
  const admin = new Client({ connectionString: maintenanceUrl("postgres") });
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE ${quoteIdentifier(scratchDatabase)}`);
  } finally {
    await admin.end();
  }

  const restoredUrl = maintenanceUrl(scratchDatabase);
  try {
    execFileSync("pg_restore", [
      "--exit-on-error", "--clean", "--if-exists", "--no-owner", "--no-acl",
      "--dbname", restoredUrl, file
    ], { stdio: "inherit" });
    execFileSync("npx", ["prisma", "migrate", "deploy"], {
      stdio: "inherit",
      cwd: "/app",
      env: { ...process.env, DATABASE_URL: restoredUrl }
    });

    const restored = new Client({ connectionString: restoredUrl });
    try {
      await restored.connect();
      const actualRows = {};
      for (const [table, expected] of Object.entries(manifest.rowCounts)) {
        const [schema, tableName] = table.split(".", 2);
        const { rows } = await restored.query(
          `SELECT COUNT(*)::text AS count FROM ${quoteIdentifier(schema)}.${quoteIdentifier(tableName)}`
        );
        actualRows[table] = rows[0].count;
        if (table !== "public._prisma_migrations" && actualRows[table] !== expected) {
          throw new Error(`Restored backup row count differs for ${table}.`);
        }
        if (table === "public._prisma_migrations" && Number(actualRows[table]) < Number(expected)) {
          throw new Error("Restored backup is missing an applied database migration.");
        }
      }
      const actualTotals = await calculateTotals(restored);
      if (!isDeepStrictEqual(actualTotals, manifest.totals)) {
        throw new Error("Restored backup totals differ from its manifest.");
      }
    } finally {
      await restored.end();
    }
    return scratchDatabase;
  } catch (error) {
    const cleanup = new Client({ connectionString: maintenanceUrl("postgres") });
    await cleanup.connect();
    try {
      await cleanup.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(scratchDatabase)} WITH (FORCE)`);
    } finally {
      await cleanup.end();
    }
    throw error;
  }
}

async function verifyLatestBackup() {
  const files = await readdir(process.env.KYB_BACKUPS_DIR ?? "/kyb/backups");
  const latest = files.filter((name) => /^kyb-.*\.dump$/.test(name)).sort().at(-1);
  if (!latest) {
    console.log("No backups are available.");
    return;
  }
  const file = join(process.env.KYB_BACKUPS_DIR ?? "/kyb/backups", latest);
  const manifest = await verifyFile(file);
  const scratch = await createScratchRestore(file, manifest);
  const admin = new Client({ connectionString: maintenanceUrl("postgres") });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE ${quoteIdentifier(scratch)} WITH (FORCE)`);
  } finally {
    await admin.end();
  }
  const client = await connect();
  try {
    await audit(client, "verify", latest);
  } finally {
    await client.end();
  }
  console.log(`Backup verified by restore: ${latest}`);
}

async function restoreBackup() {
  if (args[0] === "--cleanup") {
    const client = new Client({ connectionString: maintenanceUrl("postgres") });
    let rows = [];
    await client.connect();
    try {
      const result = await client.query(
        `SELECT datname FROM pg_database WHERE datname LIKE 'kyb_before_restore_%' ORDER BY datname`
      );
      rows = result.rows;
      if (rows.length === 0) {
        console.log("No previous restored databases need cleanup.");
      }
      for (const row of rows) {
        await client.query(`DROP DATABASE ${quoteIdentifier(row.datname)} WITH (FORCE)`);
      }
    } finally {
      await client.end();
    }
    const auditClient = await connect();
    try {
      await audit(auditClient, "restore-cleanup");
    } finally {
      await auditClient.end();
    }
    return;
  }

  const backupDir = process.env.KYB_BACKUPS_DIR ?? "/kyb/backups";
  const available = (await readdir(backupDir)).filter((name) => /^kyb-.*\.dump$/.test(name)).sort().reverse();
  if (!args[0]) {
    console.log(available.join("\n") || "No backups are available.");
    return;
  }
  const fileName = basename(args[0]);
  if (fileName !== args[0] || !available.includes(fileName)) {
    throw new Error("Choose a backup file from the KYB backups folder.");
  }
  const file = join(backupDir, fileName);
  const manifest = await verifyFile(file);
  await backup();
  const scratch = await createScratchRestore(file, manifest);

  const admin = new Client({ connectionString: maintenanceUrl("postgres") });
  await admin.connect();
  const oldDatabase = `kyb_before_restore_${Date.now()}`;
  let firstRenameSucceeded = false;
  try {
    await admin.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'kyb' AND pid <> pg_backend_pid()`);
    await admin.query(`ALTER DATABASE kyb RENAME TO ${quoteIdentifier(oldDatabase)}`);
    firstRenameSucceeded = true;
    try {
      await admin.query(`ALTER DATABASE ${quoteIdentifier(scratch)} RENAME TO kyb`);
    } catch (error) {
      await admin.query(`ALTER DATABASE ${quoteIdentifier(oldDatabase)} RENAME TO kyb`);
      firstRenameSucceeded = false;
      throw error;
    }
  } catch (error) {
    if (!firstRenameSucceeded) {
      await admin.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(scratch)} WITH (FORCE)`).catch(() => undefined);
    }
    throw error;
  } finally {
    await admin.end();
  }
  const client = await connect();
  try {
    await audit(client, "restore", fileName);
  } finally {
    await client.end();
  }
  console.log(`Restored ${fileName}. Previous database retained as ${oldDatabase}.`);
}

async function exportAll() {
  const backupUrl = process.env.KYB_BACKUP_DATABASE_URL;
  const outputDir = process.env.KYB_EXPORTS_DIR ?? "/kyb/exports";
  if (!backupUrl) throw new Error("The read-only backup database URL is not configured.");
  await mkdir(outputDir, { recursive: true });

  const day = localBackupStamp().slice(0, 10);
  let outputFile = join(outputDir, `kyb-export-${day}.zip`);
  try {
    await access(outputFile);
    outputFile = join(outputDir, `kyb-export-${localBackupStamp()}.zip`);
    await access(outputFile);
    throw new Error("An export already exists for today. Wait before exporting again.");
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("An export already exists")) throw error;
  }

  const workspace = await mkdtemp(join(tmpdir(), "kyb-export-"));
  const partialZip = `${outputFile}.partial`;
  const exporter = new Client({ connectionString: backupUrl });
  let reader;
  try {
    await exporter.connect();
    await exporter.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const snapshotResult = await exporter.query("SELECT pg_export_snapshot() AS snapshot");
    const snapshot = snapshotResult.rows[0].snapshot;
    if (typeof snapshot !== "string" || !/^[0-9A-Fa-f-]+$/.test(snapshot)) {
      throw new Error("PostgreSQL returned an invalid export snapshot identifier.");
    }

    const snapshotReader = new Client({ connectionString: backupUrl });
    reader = snapshotReader;
    await snapshotReader.connect();
    await snapshotReader.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await snapshotReader.query(`SET TRANSACTION SNAPSHOT '${snapshot}'`);
    const { rows: tables } = await snapshotReader.query(`
      SELECT schemaname, tablename FROM pg_tables
      WHERE schemaname = 'public' ORDER BY tablename
    `);
    for (const { schemaname, tablename } of tables) {
      const { rows, fields } = await snapshotReader.query(
        `SELECT * FROM ${quoteIdentifier(schemaname)}.${quoteIdentifier(tablename)}`
      );
      const headers = fields.map(({ name }) => name);
      const csvRows = rows.map((row) => Object.fromEntries(
        Object.entries(row).map(([key, value]) => [key, exportValue(value)])
      ));
      const safeName = tablename.replace(/[^A-Za-z0-9_-]/g, "_");
      await writeFile(join(workspace, `${safeName}.csv`), serializeCsv(headers, csvRows), "utf8");
    }

    const reports = [
      ["party-ledgers.csv", `
        SELECT "id"::text AS "partyId", "type", "name", "openingBalanceDate"::text AS "openingBalanceDate",
          "openingBalanceGst"::text AS "openingBalanceGst", "openingBalanceNonGst"::text AS "openingBalanceNonGst",
          "openingBalanceSide"
        FROM "Party" ORDER BY "name"
      `],
      ["sales-register.csv", `
        SELECT s."date"::text AS "date", s."invoiceNo", p."name" AS "customer",
          p."gstin" AS "customerGstin", s."isGst", s."grandTotal"::text AS "grandTotal"
        FROM "Sale" s JOIN "Party" p ON p."id" = s."partyId"
        WHERE s."deletedAt" IS NULL ORDER BY s."date", s."invoiceNo"
      `],
      ["purchase-register.csv", `
        SELECT purchase."date"::text AS "date", purchase."supplierBillNo", party."name" AS "supplier",
          purchase."isGst", purchase."grandTotal"::text AS "grandTotal"
        FROM "Purchase" purchase JOIN "Party" party ON party."id" = purchase."partyId"
        WHERE purchase."deletedAt" IS NULL ORDER BY purchase."date", purchase."supplierBillNo"
      `],
      ["stock-on-hand.csv", `
        SELECT "itemId", "name", "unit", SUM("quantity")::text AS "quantity"
        FROM (
          SELECT material."id"::text AS "itemId", material."name", material."unit"::text AS "unit",
            COALESCE(SUM(movement."change"), 0) AS "quantity"
          FROM "RawMaterial" material
          LEFT JOIN "StockMovement" movement ON movement."materialId" = material."id"
          GROUP BY material."id", material."name", material."unit"
          UNION ALL
          SELECT product."id"::text AS "itemId", product."name", 'PIECE' AS "unit",
            COALESCE(SUM(movement."change"), 0) AS "quantity"
          FROM "Product" product
          LEFT JOIN "StockMovement" movement ON movement."productId" = product."id"
          GROUP BY product."id", product."name"
        ) stock GROUP BY "itemId", "name", "unit" ORDER BY "name"
      `],
      ["gst-summary-by-month.csv", `
        SELECT date_trunc('month', invoice."date")::date::text AS "month", 'OUTPUT' AS "taxType",
          item."gstRate"::text AS "gstRate", SUM(item."taxableValue")::text AS "taxableValue",
          SUM(item."cgst")::text AS "cgst", SUM(item."sgst")::text AS "sgst",
          SUM(item."igst")::text AS "igst"
        FROM "SaleItem" item JOIN "Sale" invoice ON invoice."id" = item."saleId"
        WHERE invoice."deletedAt" IS NULL AND invoice."isGst"
        GROUP BY 1, 2, 3
        UNION ALL
        SELECT date_trunc('month', purchase."date")::date::text, 'INPUT',
          item."gstRate"::text, SUM(item."taxableValue")::text,
          SUM(item."cgst")::text, SUM(item."sgst")::text, SUM(item."igst")::text
        FROM "PurchaseItem" item JOIN "Purchase" purchase ON purchase."id" = item."purchaseId"
        WHERE purchase."deletedAt" IS NULL AND purchase."isGst"
        GROUP BY 1, 2, 3
        ORDER BY 1, 2, 3
      `]
    ];
    for (const [fileName, query] of reports) {
      const { rows, fields } = await snapshotReader.query(query);
      await writeFile(
        join(workspace, fileName),
        serializeCsv(fields.map(({ name }) => name), rows.map((row) => Object.fromEntries(
          Object.entries(row).map(([key, value]) => [key, exportValue(value)])
        ))),
        "utf8"
      );
    }
    await writeFile(join(workspace, "README.txt"),
      "KYB readable export\n\n" +
      "Each table CSV includes all rows as stored, including soft-deleted records and archived master rows.\n" +
      "CSV files are UTF-8 with a BOM. Dates use YYYY-MM-DD and decimal values use a dot without grouping.\n" +
      "Cells beginning with =, +, -, or @ are prefixed with an apostrophe to prevent spreadsheet formula execution.\n" +
      "party-ledgers.csv currently contains party opening-balance lines; transaction ledger reports are added with the accounting screens.\n" +
      "The plain SQL dump is a PostgreSQL-readable snapshot of the database.\n",
      "utf8");

    execFileSync("pg_dump", [
      "--format=plain", "--no-owner", "--no-acl", `--snapshot=${snapshot}`,
      "--file", join(workspace, "kyb.sql"), pgToolUrl(backupUrl)
    ], { stdio: "inherit" });
    await snapshotReader.query("COMMIT");
    await snapshotReader.end();
    reader = undefined;
    await exporter.query("COMMIT");
    await exporter.end();

    const output = createWriteStream(partialZip, { flags: "wx" });
    const archive = new ZipArchive({ zlib: { level: 9 } });
    const finished = new Promise((resolve, reject) => {
      output.on("close", resolve);
      output.on("error", reject);
      archive.on("error", reject);
    });
    archive.pipe(output);
    archive.directory(workspace, false);
    await archive.finalize();
    await finished;
    await rename(partialZip, outputFile);

    const client = await connect();
    try {
      await audit(client, "Export", basename(outputFile));
    } finally {
      await client.end();
    }
    console.log(`Readable export created: ${outputFile}`);
  } finally {
    if (reader) {
      await reader.query("ROLLBACK").catch(() => undefined);
      await reader.end().catch(() => undefined);
    }
    if (!exporter.ended) {
      await exporter.query("ROLLBACK").catch(() => undefined);
      await exporter.end().catch(() => undefined);
    }
    await rm(partialZip, { force: true });
    await rm(workspace, { recursive: true, force: true });
  }
}

function exportValue(value) {
  return value instanceof Date ? value.toISOString() : value;
}
async function run() {
  if (command === "status") return status();
  if (!(command === "export" && args[0] === "--scheduled")) await confirm();
  if (command === "setup") return initialize();
  if (command === "reset-password") return changePassword();
  if (command === "unlock") return unlock();
  if (command === "logout-all") return logoutAll();
  if (command === "backup") return backup();
  if (command === "export") return exportAll();
  if (command === "verify") return verifyLatestBackup();
  if (command === "restore") return restoreBackup();
  if (command === "delete-all-data") return deleteAllData();
  if (command === "apply-db-passwords") return applyDbPasswords();
  if (command === "migrate") return runMigrations();
  if (command === "update" || command === "upgrade-postgres" || command === "reset-db-passwords") {
    throw new Error(`${command} runs from the host: use kyb.sh or kyb.ps1.`);
  }
  if (command === "init-env") {
    console.log(".env is generated by the host script. If it is missing, run kyb init-env on the host.");
    return;
  }
  if (command === "set-backup-copy") {
    if (!args[0]) throw new Error("Usage: kyb set-backup-copy <folder>");
    const client = await connect();
    try {
      await audit(client, "set-backup-copy", args[0]);
    } finally {
      await client.end();
    }
    console.log("The host script is installing the copy job and copying existing backups.");
    return;
  }
  throw new Error(`Command not implemented in this foundation build: ${command}`);
}

run().catch((error) => {
  const message = (error instanceof Error ? error.message : "Unexpected KYB command failure.")
    .replace(/postgres(?:ql)?:\/\/[^\s@]+@/gi, "postgresql://[redacted]@");
  console.error(`KYB command failed: ${message}`);
  process.exitCode = 1;
});

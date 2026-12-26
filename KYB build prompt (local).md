# Build "KYB (Know Your Business)"

A single-user web app for managing stock, purchases, sales, production costing, labour payments and GST billing for my small manufacturing business. It runs **locally on one computer at my business** and is used **only on that computer**, in a browser at `http://localhost:8080`. It is not reachable from the Wi-Fi, the local network or the internet. Only I can access the data.

Follow this spec exactly. **Where this spec states a default, use it without asking. Ask me before making any design choice not covered here.**

**Two goals override everything else:**
1. **I must never be locked out permanently.** Anyone with physical access to the KYB computer (that is me) can always get back in with the recovery commands in §5.5, without losing data.
2. **My data must never be lost or become unreadable.** Everything is saved on this computer, copied to a second location, and readable years later. No setting, key or certificate may exist whose loss makes the data unrecoverable (see §5.6).

---

## 1. Tech stack and deployment

- Next.js (App Router) + TypeScript (strict) + Tailwind, built with `output: "standalone"`
- PostgreSQL (local, in Docker) via Prisma: the newest stable major version at build time, pinned to an exact version
- zod for all input validation
- Money, quantities and weights use `Decimal` (Prisma `Decimal` / `decimal.js`), **never floating point**
- Password hashing: `@node-rs/argon2` (argon2id). List it in `serverExternalPackages` in `next.config.ts`.
- Session cookie: `jose` (JWE, encrypted + authenticated), so it works in middleware and server code.
- Tests: Vitest (logic and integration, against a separate test database) and Playwright (route access checks)
- **Dates:** all business dates (`date`, `openingBalanceDate`, `periodStart`, `periodEnd`) are stored as Prisma `DateTime @db.Date` and interpreted in **IST (Asia/Kolkata)**. Set `TZ=Asia/Kolkata` in every container and never decide a date, period or financial year from UTC.

### Local deployment (Docker Compose, this computer only)

Deliver a `docker-compose.yml` with these services, all with `restart: unless-stopped` so KYB comes back by itself after a reboot or power cut:

| Service | Purpose | Network exposure |
|---|---|---|
| `db` | PostgreSQL (image pinned to an exact version), data in the volume `kyb_pgdata` (see §5.6) | **Not published at all.** Internal Docker network only. |
| `app` | The Next.js standalone server, connecting as `kyb_app` | Published **only** as `127.0.0.1:${KYB_PORT}:3000` (`KYB_PORT` default `8080`, set in `.env`) |
| `backup` | Scheduled backups, exports and restore checks (see §5.6). Uses the official Postgres image of the **same pinned version** as `db`, so `pg_dump`/`pg_restore` always match. | None |
| `tools` | Runs the `kyb` CLI (§5.5). Not running normally; started on demand with `docker compose run --rm tools kyb <command>`. Same Postgres client version as `db`, plus Node for the app's scripts. It is the **only** service that gets the `kyb_owner` password. | None |

- **Loopback only:** every published port binds to `127.0.0.1`, never `0.0.0.0` or a LAN IP. A test checks the compose file for this. No reverse proxy, no certificates and no HTTPS are needed, because traffic never leaves the computer and browsers treat `localhost` as a secure context.
- **Host check:** the app rejects (400) any request whose `Host` header is not `localhost:${KYB_PORT}` or `127.0.0.1:${KYB_PORT}`, to block DNS-rebinding attacks from websites open in the same browser. If port 8080 is already used by another program, changing `KYB_PORT` in `.env` is the only change needed; everywhere this spec says `8080` means `KYB_PORT`.
- **Folders are bind mounts:** `KYB/backups` and `KYB/exports` on the host are bind-mounted into `backup` and `tools`, so the files are real files on the computer's disk, outside Docker. Only the live database is inside a Docker volume.
- Supported host OS: Windows 10/11 (Docker Desktop with WSL2), macOS or Linux. The README covers: installing Docker, setting Docker to start on login, adding a desktop shortcut that opens `http://localhost:8080`, confirming that **no firewall rule** is needed (nothing listens on the network), and turning on full-disk encryption (BitLocker / FileVault / LUKS).
- **No port forwarding on the router and no LAN or remote access, ever.** Opening KYB to the network or internet would need a new spec.
- **Fixed install folder:** `C:\KYB` on Windows, `~/KYB` on macOS/Linux. Backups and exports live in `KYB/backups` and `KYB/exports` there, as ordinary files I can see in File Explorer / Finder.
- **Host scripts:** `kyb.ps1` (Windows) and `kyb.sh` (macOS/Linux) in the install folder are the only thing I ever type. They wrap `docker compose run --rm tools kyb …`, and also do the few steps that must happen on the host: creating the external volume before the first `docker compose up`, and installing the host copy job (§5.6). The recovery commands must work even when the `app` container is broken or stopped.
- Updates: `kyb update` pulls the new code, **takes a backup first**, builds the new image, stops `app`, runs migrations as `kyb_owner`, then starts the new `app`. If the build or a migration fails, it restores that backup, starts the previous image again and reports what failed.

---

## 2. Data model

Every table has `id`, `createdAt` and `updatedAt`. Use enums wherever a field has a fixed set of values. Tables marked **(soft)** also have `deletedAt`.

### Precision and limits (enforced in zod AND as database CHECK constraints)

**Must be > 0**

| Field | DB type | Max |
|---|---|---|
| Rates / prices per unit: `PurchaseItem.rate`, `SaleItem.price`, `Product.sellingPrice` | `Decimal(12,2)` | ₹10,00,000 |
| Payment amount: `Payment.amount`, `LabourPayment.amount` | `Decimal(12,2)` | ₹1,00,00,000 |
| `Product.pieceRate` | `Decimal(12,2)` | ₹10,000 |
| kg / metre quantities: `PurchaseItem.quantity`, `BatchMaterial.quantityUsed` | `Decimal(12,3)` | 1,00,000 per line |
| Piece quantities: `SaleItem.qty`, `ProductionBatch.qtyMade`, and quantities of PIECE-unit materials | `Decimal(12,3)`, must be a whole number | 10,00,000 per line |

**Must be ≥ 0** (zero is valid)

| Field | DB type | Rule |
|---|---|---|
| `Party.openingBalanceGst`, `Party.openingBalanceNonGst` | `Decimal(12,2)` | ≤ ₹1,00,00,000 |
| Computed values: `taxableValue`, `cgst`, `sgst`, `igst`, `lineTotal`, `grandTotal` | `Decimal(16,2)` | ≥ 0 |
| `BatchMaterial.wastage`, `SaleItem.weight` (optional) | `Decimal(12,3)` | ≥ 0; wastage ≤ quantityUsed |
| `PurchaseItem.gstRate`, `SaleItem.gstRate`, `Product.gstRate` | enum | 0, 5, 12, 18 or 28 |

**Signed** (may be negative)

| Field | DB type | Rule |
|---|---|---|
| `Sale.roundOff` | `Decimal(6,2)` | −0.50 to +0.50 |
| `Purchase.roundOff` | `Decimal(6,2)` | −1.00 to +1.00, editable to match the supplier's printed bill |
| `StockMovement.change`, `StockAdjustment.change` | `Decimal(12,3)` | ≠ 0; absolute value within the quantity limits above |

### Tables

- **Settings** (single row): businessName, address, gstin, state, invoicePrefix (default `KYB`)
- **RawMaterial**: name, unit enum `[KG | METRE | PIECE]`, isActive (default true). The unit cannot be changed once the material has any stock movement.
- **Product**: name, color, sellingPrice (per piece), pieceRate, hsnCode, gstRate, isActive (default true). Products are **always sold and stocked by piece**.
- **Party**: type enum `[SUPPLIER | CUSTOMER]` (one type only), name, nameNormalized, phone, gstin (optional), address, state, openingBalanceGst, openingBalanceNonGst, openingBalanceSide enum `[THEY_OWE_ME | I_OWE_THEM]`, openingBalanceDate, isActive (default true). Unique constraint on `(type, nameNormalized)` (lower-case, trimmed, single spaces) to block duplicates. Fields are stored in plain text; protection comes from the machine's disk encryption and the database never being reachable from the network.
- **Worker**: name, isActive (default true)
- **Purchase (soft)**: partyId (must be a SUPPLIER), date, supplierBillNo (optional), isGst, pricesIncludeGst, roundOff, grandTotal
- **PurchaseItem**: purchaseId, materialId, quantity (in the material's unit), rate (per unit), gstRate (0 when not a GST bill), plus stored computed taxableValue, cgst, sgst, igst and lineTotal
- **Sale (soft)**: partyId (must be a CUSTOMER), date, invoiceNo (unique, see §3 rule 11), financialYear, isGst, pricesIncludeGst, placeOfSupplyState (defaults to the customer's state, editable), roundOff, grandTotal
- **SaleItem**: saleId, productId, qty (pieces), weight (optional, reference only), price (per piece), gstRate, plus stored computed taxableValue, cgst, sgst, igst and lineTotal
- **InvoiceCounter**: financialYear (unique), lastNumber
- **Payment (soft)**: partyId, date, amount, direction `[IN | OUT]`, bucket `[GST | NON_GST]`, isRefund, note
- **ProductionBatch (soft)**: productId, workerId, date, qtyMade (pieces), labourCost (snapshot)
- **BatchMaterial**: batchId, materialId, quantityUsed (in the material's unit; includes wastage), wastage (same unit, report-only, ≤ quantityUsed)
- **LabourPayment (soft)**: workerId, periodStart, periodEnd, amount
- **StockAdjustment (soft)**: date, materialId?, productId?, change (≠ 0), unitRate (optional `Decimal(12,2)` > 0; **required** for an OPENING adjustment of a raw material), reason `[OPENING | PHYSICAL_COUNT | DAMAGE | OTHER]`, note. A CHECK constraint requires exactly one of materialId or productId.
- **StockMovement**: date, materialId?, productId?, change, reason enum `[PURCHASE | SALE | PRODUCTION_USE | PRODUCTION_OUTPUT | ADJUSTMENT | REVERSAL]`, refType enum `[PURCHASE | SALE | BATCH | ADJUSTMENT]`, refId. A CHECK constraint requires **exactly one** of materialId or productId. Rows are append-only: never updated, never deleted.
- **AuthState** (single row): passwordHash (argon2id), sessionVersion (int)
- **LoginAttempt**: success, createdAt. Rows older than 30 days are purged.
- **AuditLog**: action `[LOGIN_SUCCESS | LOGIN_FAILURE | CREATE | UPDATE | DELETE | RESTORE | ARCHIVE | LOGOUT_ALL | RECOVERY_CLI]`, entity, entityId, before (JSON), after (JSON), createdAt. **Never** store passwords, or password hashes in before/after.

---

## 3. Business rules

1. **Stock is never stored.** Current stock = `SUM(StockMovement.change)` per material or product.
2. **Purchase save** writes a `+` movement for each item in the material's unit.
3. **Sale save** writes a `−` movement (pieces) for each product.
4. **ProductionBatch save**, in one transaction: a `−` movement for each raw material used (quantityUsed), a `+` movement for the finished product (qtyMade pieces), and `labourCost = qtyMade × product.pieceRate`, snapshotted at save time (never recalculated live).
5. **No negative stock, ever.** Every write that reduces stock (sales, batches, negative adjustments, and edits or deletes of purchases, batches or adjustments) is blocked if any affected stock would go below zero. The check runs **inside the same transaction, after taking a row lock** (`SELECT … FOR UPDATE` on the affected RawMaterial/Product rows, through Prisma `$queryRaw` tagged templates only) so two concurrent saves can't both pass.
6. **Edits and deletes use reversal entries.** Existing movements are never changed or removed. An edit adds `REVERSAL` movements that cancel the old ones, then writes the new movements, all in one transaction. Child line rows (PurchaseItem, SaleItem, BatchMaterial) may be replaced on edit; the audit log keeps the before/after values. A soft delete adds reversal movements only. A restore re-applies them (with the negative-stock check).
7. **Stock adjustment screen** adds or removes stock with a required reason (Opening, Physical count, Damage or Other) and an optional note. An OPENING adjustment of a raw material also requires a unit rate.
8. **Labour.** Periods run 1st–15th and 16th to the last day of the month, in IST. For a worker and period: due = SUM(batch labourCost in period, non-deleted) − SUM(LabourPayments for that period, non-deleted). Partial payments are allowed up to the due amount. Batches may be edited or deleted after a period is paid; the due may then go **negative** (overpaid). A negative due stays in that period (not carried forward), is shown in red, and "Mark as paid" is disabled when due ≤ 0.
9. **Party balances are kept as two separate buckets.** For each party:
   - **GST due** = opening GST balance + GST bills (grandTotal) − payments in the GST bucket
   - **Non-GST due** = opening non-GST balance + non-GST bills (grandTotal) − payments in the non-GST bucket
   - **Total due** = GST due + non-GST due

   For customers, the bills are sales and the normal payment direction is IN. For suppliers, the bills are purchases and the normal direction is OUT. A payment in the opposite direction is allowed only with `isRefund = true`, and it increases the due in its bucket. The opening balance side sets the sign.
10. **GST is chosen per bill**, on both sales and purchases:
    - `isGst = false` → gstRate 0 and no tax; line total = qty × rate.
    - `isGst = true` → each line has a gstRate (on sales it fills in from the product and stays editable; on purchases it is typed in). `pricesIncludeGst` chooses whether the price typed includes or excludes tax.
    - **Sales:** if `Sale.placeOfSupplyState` equals the business state, tax is split into **CGST + SGST** (half each); otherwise **IGST**.
    - **Purchases:** if the supplier's state equals the business state, CGST + SGST; otherwise IGST.
    - Tax is calculated **per line** and rounded to 2 decimals (half-up). On sales, the bill total is rounded to the nearest rupee and the difference is stored and printed as "Round off". On purchases, round off is calculated the same way but **editable** (within ±₹1.00) to match the supplier's printed bill.
    - Party balances use `grandTotal`, which includes tax and round off.
11. **Invoice numbering.** GST and non-GST sales share **one series per financial year** (April–March, IST), formatted `{prefix}/{FY}/{0001}` e.g. `KYB/2026-27/0001`. The number is allocated inside the sale transaction from `InvoiceCounter` with a row lock. Numbers are never reused. A deleted sale keeps its number and prints as **CANCELLED**. GST bills print as "Tax Invoice"; non-GST bills print as "Bill".
12. **Stock value.**
    - Raw materials: quantity × weighted-average rate per unit. The average covers all non-deleted purchases of that material (taxable rate, excluding GST) **plus** OPENING adjustments with their unit rate. If a material has no rate at all, its value is ₹0 and the dashboard shows "no rate" next to it.
    - Products: quantity × sellingPrice.
13. **Soft delete and archiving.**
    - Purchase, Sale, Payment, ProductionBatch, LabourPayment and StockAdjustment are never hard-deleted. Deleted records can be viewed and restored from their list screens.
    - RawMaterial, Product, Party and Worker are never deleted; they are **archived** (`isActive = false`). Archived items are hidden from pickers on new entries but stay visible in history, reports and existing records, and can be reactivated.
14. **Every multi-table write** uses a Prisma interactive transaction.

---

## 4. Screens

All screens are designed for a laptop or desktop screen (from 1366×768 up) and still work when the browser window is made narrow. They are keyboard-friendly: logical tab order, Enter saves a form, and on purchase/sale/batch forms a shortcut adds a new item row.

1. **Login**: password only, with a "Show password" toggle. One generic error message. Below the form, a small permanent line: "Forgot your password? On the KYB computer, run the reset command in the README." (no other detail).
2. **Dashboard**:
   - raw-material stock (with units) and product stock
   - total stock value (with "no rate" flags)
   - this month's sales (total, with the GST part shown separately)
   - this month's purchase quantity **per material**, with units
   - customer dues and supplier dues, each split into GST / non-GST / total
   - labour due this cycle
   - a "Quick add sale" button
   - a **data safety** line: time of the last verified backup, whether the second copy succeeded, and free disk space. It turns red if the last verified backup is older than 26 hours, the second copy failed or isn't set up, the last restore check failed, or free disk space is under 5 GB.
3. **Raw materials, Products, Parties, Workers**: list, search, add, edit, archive and reactivate, with an Active / Archived filter. Search and pagination happen in the database.
4. **Purchases**: list and add/edit, with repeatable item rows, a GST bill switch, a prices-include-GST switch, a live tax breakdown, an editable round-off field and the grand total.
5. **Sales**: the same as purchases (round off is automatic), plus a place-of-supply field (defaults to the customer's state) and a printable invoice page (print CSS) showing business details, customer GSTIN/state, place of supply, HSN codes, CGST/SGST or IGST, round off, the total in words, and a CANCELLED watermark when deleted.
6. **Production**: new/edit batch with material rows (quantity used and wastage), showing the computed labour cost and the stock still available for each material **before saving**.
7. **Payments**: money in or out against a party, with a GST / non-GST bucket switch and a Refund checkbox.
8. **Stock adjustment**: add or remove stock, with a reason; a unit-rate field appears for OPENING raw-material adjustments.
9. **Labour**: pick a worker and period, show earned, paid and due (red if negative), and pay a full or partial amount.
10. **Reports**:
    - party ledger (opening balance as the first line, running balance per bucket)
    - stock history for each material or product
    - GST summary (output tax from GST sales, input tax from GST purchases, by rate and month; non-GST bills listed separately)
    - wastage per material and per batch
    - CSV export for all of these. CSV cells are escaped against formula injection (prefix cells starting with `= + - @` with `'`).
11. **Audit log viewer**: filter by entity, action and date; view before and after values.
12. **Settings**:
    - business details
    - **Security:** change password (requires the current password; the new one is typed twice, at least 12 characters). Changing it logs out every other browser session.
    - **Backups:** "Back up now" and "Export all data now" buttons, the backup copy folder in use, and the list of recent backups with size, time and check result (passed / failed)
    - "Log out all devices" and a logout button

---

## 5. Security requirements (mandatory)

### 5.1 Authentication
- Single user, **password only** (no two-factor code, no authenticator app, no recovery codes). This is safe because KYB is reachable only from this computer: anyone who can reach the login page is already sitting at the computer, so the computer's own login password and disk encryption are the real outer lock (see §5.8).
- **First-run setup is command-line only** (`kyb setup`, see §5.5). There is **no** web sign-up or setup page. Until setup has been run, the login page shows "KYB is not set up yet. Run the setup command on the KYB computer." and every other route returns 503.
- The password hash (argon2id) is stored **in the database** (`AuthState`), not in env files, so it can be reset from the command line (§5.5) without editing config. Minimum password length 12; no other complexity rules and no forced expiry.
- **Session:** a `jose` JWE cookie that is httpOnly, host-only and sameSite=strict, with a **30-day** expiry, renewed on use. The `secure` flag is **off**, because the app is served over plain HTTP on localhost (some browsers drop secure cookies there, which would cause a login loop). The cookie carries `sessionVersion`; every server-side check compares it with `AuthState.sessionVersion`. "Log out all devices" increments the version. Logout clears the cookie.
- **Login rate limit, stored in the database** (`LoginAttempt`):
  - 10 failures in 5 minutes causes a **1-minute** wait. That is the only limit: there is no longer lockout of any kind.
  - The wait expires on its own and can be cleared at once with `kyb unlock` (§5.5).
  - Use argon2 verify (constant time), run a dummy verify during the wait so timing doesn't reveal it, and show one generic error message for every failure.
- **Middleware** blocks every page and API route except `/login`, `/api/health` and static assets. It only verifies the `jose` cookie (no Prisma, no argon2 there). **Also** call `requireSession()` inside every server action, route handler and server component that reads data; it checks the cookie, its expiry and `sessionVersion` against the database. Never rely on middleware alone.
- `/api/health` returns only `{ ok, db, migrationsUpToDate, lastBackupAt }`, with no business data.

### 5.2 Secrets and env
- The only secrets are `SESSION_SECRET` and the three database role passwords. `kyb init-env` generates all of them into `.env` on first install. **None of them can lock me out or lose data:** a new `SESSION_SECRET` just means logging in again, and the database passwords can be reset by `kyb reset-db-passwords` from the machine.
- Secrets are server-only (`server-only` import in every module that reads them, no `NEXT_PUBLIC_` secrets). Validate all env variables at startup with zod and print a clear error naming the missing variable if invalid.
- **No application-level field encryption and no encryption keys** whose loss would make data unreadable. Data at rest is protected by the OS full-disk encryption described in the README.

### 5.3 Database protection
- **Two database roles:**
  - `kyb_app`: used at runtime. SELECT, INSERT, UPDATE on app tables. **DELETE allowed only on** `PurchaseItem`, `SaleItem`, `BatchMaterial` (replacing line rows on edit) and `LoginAttempt` (30-day purge). **No DELETE** on soft-delete tables, master tables, `StockMovement` or `AuditLog`. **No UPDATE** on `StockMovement` or `AuditLog`.
  - `kyb_owner`: owns the schema, used **only** by the `tools` container (migrations and the recovery commands). Its password is never given to `app`. The `backup` service uses a third role, `kyb_backup`, with read-only access (SELECT on all tables, plus `CREATEDB` only for the scratch `kyb_verify` database).
- Deliver the roles and grants as a committed SQL migration plus a verification script that proves `kyb_app` can't delete or update the protected tables.
- The database port is never published, not even on localhost (see §1). Admin access is through `docker compose exec db psql`.
- **Prisma only.** No raw SQL built by string concatenation. The only raw SQL allowed is `$queryRaw` tagged templates for row locks, plus the migration SQL files.

### 5.4 Web protections
- Validate every input on the server with zod `.strict()` schemas (reject unknown fields). Client-side validation is for convenience only.
- **CSRF:** use server actions for all mutations. Any route handler that changes data checks that `Origin` is `http://localhost:8080` or `http://127.0.0.1:8080`. Cookies are sameSite=strict.
- **Security headers** (from middleware):
  - Content-Security-Policy: `script-src 'self' 'nonce-…' 'strict-dynamic'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`. Pass the nonce via a request header from middleware.
  - X-Frame-Options DENY, X-Content-Type-Options nosniff, Referrer-Policy no-referrer, and a Permissions-Policy that disables camera, microphone, geolocation and others.
  - **Do NOT send Strict-Transport-Security (HSTS).** The app runs on plain HTTP on localhost, and HSTS on localhost can stop the browser opening it (and break other local tools).
- Escape all output (React defaults). **Never** use `dangerouslySetInnerHTML`.
- Show generic error messages to the user. Log details server-side only, with a logger that redacts sensitive fields. Never log passwords, password hashes, cookies or full request bodies.
- Mark all pages noindex (`robots` metadata plus an `X-Robots-Tag` header) and add a `robots.txt` that disallows everything.

### 5.5 Recovery commands (the anti-lockout guarantee)
Provide one CLI, `kyb`, run on the KYB computer through the host scripts `kyb.ps1` / `kyb.sh` (§1), which start the `tools` container. It connects as `kyb_owner`. Because it needs access to the computer itself, it is the root of trust: it never asks for the old password. Every command except `status` asks me to type `YES` to confirm, and writes a `RECOVERY_CLI` audit entry.

| Command | What it does |
|---|---|
| `kyb setup` | First-run only: creates the external volume and `.env` (via `init-env`), starts the stack, runs migrations, asks for a new password (hidden prompt, typed twice, at least 12 characters), asks for the backup copy folder and installs the host copy job, then takes the first backup. Refuses to run if setup is already done (use `reset-password` instead). |
| `kyb status` | Shows whether setup is done, whether a login wait is active, the last backup time and app/db health. |
| `kyb unlock` | Clears all login lockouts (deletes `LoginAttempt` failures). |
| `kyb reset-password` | Sets a new password (hidden prompt, typed twice). Increments `sessionVersion`. |
| `kyb logout-all` | Increments `sessionVersion`. |
| `kyb backup` | Takes a verified backup immediately and copies it to the second location (§5.6). |
| `kyb export` | Writes a full readable export (CSV + SQL) of all data immediately (§5.6). |
| `kyb verify` | Restores the latest backup into a scratch database and compares it with the live data (§5.6). |
| `kyb set-backup-copy <folder>` | Sets or changes the second backup location (host script), reinstalls the host copy job and copies all existing backups and exports there. |
| `kyb update` | Safe update (§1). |
| `kyb upgrade-postgres` | Safe Postgres major-version upgrade by backup → new empty database → restore → row-count check; keeps the old volume until I confirm (§5.6). |
| `kyb restore <file>` | 1) checks the file's `.sha256`, 2) takes a safety backup of the current data, 3) restores the file into a scratch database `kyb_restore` and runs any newer migrations on it, 4) checks it against the file's manifest, 5) stops `app`, renames `kyb` → `kyb_before_restore_<time>` and `kyb_restore` → `kyb`, 6) starts `app`. The old database is kept until I run `kyb restore --cleanup`. If any step fails, the current data is left untouched and `app` is started again. Run with no file, it lists the available backups newest first. |
| `kyb init-env` / `kyb reset-db-passwords` | Generates `.env` / sets new random role passwords and updates `.env`. |

None of these commands deletes business data. `restore` and `upgrade-postgres` always back up first and never remove the previous data until the new data has been checked.

### 5.6 Auditing, data safety and backups
- Write to AuditLog on login success and failure, logout-all, recovery commands, and every create, edit, delete, restore and archive, inside the same transaction as the change.

**Goal: every saved entry stays on this computer and can be read years later, even if Docker, the app or the computer itself breaks.** At most the last hour of entries may be lost in the worst case (computer destroyed); normally nothing is lost.

**Where the data lives**
- The live database is in the Docker volume `kyb_pgdata`. It is declared `external: true` in `docker-compose.yml` and created once by `kyb setup`, so `docker compose down`, `down -v` and rebuilding the containers **can never delete it**.
- No script, command or README step may ever run `docker compose down -v`, `docker volume rm`, `docker system prune --volumes` or delete the `backups` / `exports` folders. A test checks the scripts for these.
- The README warns in bold that uninstalling Docker Desktop or using its "Reset to factory defaults" / "Clean / Purge data" deletes the live database, and to run `kyb backup` and check the second copy first.

**The database never silently loses a save**
- Postgres runs with `fsync=on`, `synchronous_commit=on` and `full_page_writes=on` (the defaults, set explicitly in config so no one turns them off), and is created with **data checksums** (`POSTGRES_INITDB_ARGS=--data-checksums`) so disk corruption is detected instead of spreading.
- `stop_grace_period: 60s` on `db` so Postgres always shuts down cleanly. The README recommends a small UPS for the computer and router.
- The app shows "Saved" **only after the transaction has committed**. If a save fails, the form keeps everything I typed and shows the error; nothing is half-saved (every multi-table write is one transaction).
- **Unsaved-form protection:** purchase, sale, batch, payment and adjustment forms autosave a draft to the browser's local storage every few seconds. Reopening the form offers "Restore unsaved draft" / "Discard". Leaving a form with unsaved changes asks for confirmation. Drafts are cleared after a successful save.
- **Disk space:** check free space in **both** places that can fill up: the Docker disk holding the live database (on Windows/macOS this is Docker Desktop's virtual disk, not C: directly) and the host disk holding `KYB/backups`. Below 5 GB on either, the dashboard turns red; below 1 GB on the database disk, new entries are blocked with a clear message (reading, exporting and backups still work) so the database never fills the disk mid-write. The README explains how to raise Docker Desktop's disk size limit.

**Backups**
- The `backup` service runs `pg_dump -Fc`:
  - **every hour, around the clock**, but only if data changed since the last backup (detected by the newest `AuditLog` id, which every write creates)
  - **every day at 21:00 IST** (always)
  - on "Back up now", `kyb backup`, and automatically before every update, migration, restore and Postgres upgrade
- Files go to `KYB/backups`, named `kyb-YYYY-MM-DD-HHmm.dump`. Keep hourly backups for 2 days, daily backups for 90 days, and **monthly backups (the last daily of each month) forever**. Old files are deleted only after a newer backup has passed its check. If a backup fails, nothing is deleted.
- Every backup is checked with `pg_restore --list` and a SHA-256 checksum file is written next to it (`.sha256`); a failed check counts as a failed backup.
- Every backup also gets a **manifest** (`.manifest.json`): row count of every table and the totals of stock, party balances and sales, calculated from **the same database snapshot** the dump used (`pg_export_snapshot` + `pg_dump --snapshot`), so entries saved during the backup can't make the numbers disagree.
- **Second copy is required**, not optional: `kyb setup` asks for the backup copy folder and won't finish without one. The README recommends a **OneDrive / Google Drive sync folder** first (it survives fire or theft of the computer), or else an external disk that stays plugged in.
- The copy is done by a **host copy job**, not by a container, because containers can't reliably see USB drives or cloud folders (and a missing bind-mounted drive would stop the container from starting). The host scripts install it as a Windows Task Scheduler task / launchd job / cron job that runs every 15 minutes and at login. It copies new files from `KYB/backups` and `KYB/exports` (`robocopy` on Windows, `rsync` elsewhere), checks each copy's SHA-256, and never deletes anything in the copy folder except files the retention rules have already removed locally. It writes the result to `KYB/backups/copy-status.json`, which the app reads.
- If the folder is missing (USB unplugged, cloud app signed out), the job retries on its next run and the dashboard turns red until it succeeds. The README also recommends a **third copy**: once a month, copy the newest monthly backup to a USB drive kept at home.
- Backups are **not encrypted by default**, so a lost key can never make them unreadable. Optional: if `BACKUP_AGE_PUBLIC_KEY` is set, only the copy in the backup copy folder is encrypted with `age`; the local copy stays plain. The README warns to store the private key on paper and on a USB drive before turning this on.

**Automatic restore check**
- Every night after the 21:00 backup, the backup service restores that backup into a scratch database `kyb_verify`, compares its row counts and totals with **the backup's manifest**, then drops the scratch database. The result is shown on the dashboard and in Settings. A failure turns the dashboard red. (`kyb verify` runs the same check on demand.)

**Readable exports (data that doesn't need KYB to open)**
- **On the 1st of every month**, and on "Export all data now" or `kyb export`, write a zip to `KYB/exports/kyb-export-YYYY-MM-DD.zip` (also copied to the second location) containing:
  - one **CSV per table** (UTF-8 with BOM so Excel shows ₹ and Hindi text correctly, dates as `YYYY-MM-DD`, decimals with a dot, no thousand separators, cells escaped against formula injection like the report CSVs), including deleted and archived rows with their `deletedAt` / `isActive` columns. The SQL dump below is the exact, unescaped copy.
  - ready-made CSVs of the main reports: party ledgers, stock on hand, GST summary by month, sales register and purchase register
  - a **plain SQL dump** (`pg_dump --format=plain`) that any PostgreSQL version can load
  - `README.txt` explaining each file and column
- Keep every monthly export forever.

**Opening the data years later**
- The Postgres major version is pinned. Changing it is done only with `kyb upgrade-postgres`, never by editing the image tag (a new major version can't read the old data folder directly). `kyb update` and `docker compose up` (via a startup check in the `db` entrypoint) refuse to start if the image's major version differs from the data folder's.
- The README section **"Getting my data back"** explains, with exact commands, how to: restore the latest backup on the same computer; set KYB up on a new computer and restore from the backup copy folder; and open the CSV exports in Excel with no KYB installed at all.
- The README documents a **monthly manual restore test** on top of the automatic nightly check.

### 5.7 Supply chain
- `.env*` in `.gitignore`; commit `.env.example` only (with placeholder values).
- Pin the Node version (`.nvmrc` + `engines`) and the Postgres and Node image versions, commit `package-lock.json`, and use `npm ci`.
- Enable Dependabot (npm, Docker and GitHub Actions). CI runs lint, typecheck, tests and `npm audit --audit-level=high`.

### 5.8 README: "If I'm locked out" (first section after install)
A plain-language checklist, in this order:
1. Forgot the password? On the KYB computer run `kyb reset-password`. Your data is not touched.
2. "Too many attempts"? Wait 1 minute, or run `kyb unlock`.
3. KYB doesn't open at all? Check Docker is running, then `docker compose up -d`, then `kyb status`. Make sure the address is exactly `http://localhost:8080`.
4. The computer died? Install KYB on a new computer and run `kyb restore` with the latest file from the backup copy folder (see "Getting my data back").

Also include: that the KYB computer itself must have its own login password (and lock automatically after a few minutes idle) and disk encryption, since it is the master key; and a suggestion to keep the KYB password in a password manager or written down somewhere safe.

---

## 6. Quality

- Prisma transactions for every multi-table write.
- A seed script for **dev only**. It refuses to run unless `ALLOW_SEED=true` is set **and** `NODE_ENV !== 'production'` **and** the database name is not `kyb` (the production database).
- **Databases:** `kyb` (production, on the KYB computer), `kyb_dev` (development) and `kyb_test` (disposable, for tests). Integration tests connect **as `kyb_app`** so permission mistakes are caught.
- **Tests (required):**
  - stock calculation, including reversal entries and the negative-stock block
  - concurrent sales that would together oversell are blocked
  - batch save (movements plus the labour snapshot, which doesn't change when pieceRate changes later)
  - editing a purchase, sale and batch to remove a line works under the `kyb_app` role; hard-deleting a sale or payment as `kyb_app` fails
  - labour periods (1st–15th / 16th–end of month, IST date boundaries, partial payments, negative due)
  - GST maths (inclusive/exclusive, CGST+SGST vs IGST from place of supply / supplier state, per-line rounding, sale round off, edited purchase round off)
  - GST / non-GST party balance buckets, including refunds, zero opening balances and round off
  - stock value, including a material stocked only by an OPENING adjustment, and one with no rate
  - invoice numbering across a financial-year boundary
  - **lockout and recovery:**
    - 10 failures cause a wait of 1 minute, never longer, even after 100 failures; a correct login works as soon as it ends
    - `kyb unlock` and `kyb reset-password` each restore access; `reset-password` and changing the password in Settings invalidate old sessions
    - the session cookie works over `http://localhost:8080` and `http://127.0.0.1:8080` in Chrome, Edge and Firefox
    - no response contains a `Strict-Transport-Security` header
  - **local-only:** every published port in `docker-compose.yml` binds to `127.0.0.1`; the `db` service publishes none; a request with any other `Host` header gets 400; a mutating route handler rejects a foreign `Origin`
  - **data safety:**
    - `kyb backup` produces a file that passes `pg_restore --list`, has a matching `.sha256`, and is copied to the second location
    - `kyb restore` takes a safety backup first; a corrupt backup file is rejected and the live data is left untouched; restoring a backup made before a newer migration ends with the current schema and all its data; the old database is still there until `--cleanup`
    - `docker compose down -v` followed by `docker compose up -d` keeps all data (external volume)
    - killing the `db` container in the middle of a sale save leaves either the whole sale or none of it after restart
    - a failed backup deletes no older backups; retention keeps hourly 2 days, daily 90 days, monthly forever
    - an unplugged backup copy folder turns the dashboard red, the containers keep running, and the host copy job succeeds on its next run after it's back
    - the nightly restore check passes on good data (including when sales are saved during the backup) and fails when a table's rows differ from the manifest
    - every `kyb` command works while the `app` container is stopped
    - the `app` container's environment does not contain the `kyb_owner` password
    - the export zip opens in Excel with correct ₹ and Hindi text, and its SQL dump loads into a fresh database
    - an unsaved sale form can be restored after closing and reopening the browser
    - entries are blocked below 1 GB free space, and backups still run
    - no script contains `down -v`, `volume rm` or `prune --volumes`
  - an unauthenticated request to **every** page, route handler and server action returns 401 or a redirect to /login
  - zod and the database both reject unknown fields, out-of-range values and zero where `> 0` is required, and both accept zero where `≥ 0` is allowed

---

## 7. Build order

**Finish and demo each step before starting the next.** A step is done when its tests pass, `npm run build` and `docker compose up` succeed, and its screens work at 1366×768.

1. **Setup, deployment and security foundation:** project scaffold, Docker Compose (db, app, backup, tools) bound to localhost only, host scripts `kyb.ps1` / `kyb.sh` with the host copy job, Host-header check, env validation and `kyb init-env`, Prisma schema (all tables), database roles and grants with verification, security headers and CSP (no HSTS), password login, rate limit, sessions with sessionVersion and logout-all, **the full `kyb` recovery CLI**, external data volume and Postgres durability settings, hourly/daily backups with checksums, required second copy, nightly restore check, monthly readable export, safe restore and Postgres upgrade, disk-space guard, form draft autosave, `/api/health`, audit log writes, Settings screen (business details, security, backups), noindex, CI + Dependabot, README with install steps, the "If I'm locked out" section and the "Getting my data back" section
2. Raw materials, purchases (with GST and round off), stock ledger, stock adjustment
3. Products and production batches
4. Parties (opening balances), sales with GST invoice and numbering, payments with GST/non-GST buckets
5. Dashboard (including the data safety line)
6. Workers and labour payments
7. Reports (party ledger, stock history, GST summary, wastage, CSV export), audit log viewer

**Start with step 1.** Before writing code, show me the Prisma schema, the roles/grants SQL and the `docker-compose.yml` for approval. Before moving to step 2, demonstrate on a test install that I can lock myself out (wrong password 10 times, forgotten password) and get back in with the `kyb` commands, and that I can delete the containers, reinstall, and restore from the backup copy folder with no data lost.

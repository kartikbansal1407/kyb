# KYB

KYB is a local-only business-management application for a small manufacturing business. It is designed to run on one computer and listen only on loopback at `http://localhost:8080`.

> **Build status:** the business screens (raw materials, products, production, purchases, parties, sales and invoices, payments, workers, labour, adjustments, stock ledger, dashboard and reports) are implemented, along with password authentication, encrypted sessions, database roles, backup/restore/export commands, disk-space guards and CSV report exports. The Docker/PostgreSQL stack and the `upgrade-postgres` command still need integration testing on a machine with Docker. Do not rely on this build as the finished business system until that testing is complete.

## Business screens

- **Dashboard:** sales for the month, stock value, customer/supplier dues, labour due for the current period, stock tables and quick add sale.
- **Masters:** raw materials, products, parties and workers with archive/reactivate and search.
- **Purchases and sales:** GST or non-GST bills, line-level tax, round off, stock movements, invoice printing and automatic invoice numbers.
- **Production and labour:** batches consume materials and add products, with per-worker labour cost and half-month labour payments.
- **Payments and adjustments:** party payments split into GST and non-GST buckets, refunds, and stock adjustments.
- **Reports:** party ledger with running balances, stock history, GST summary by month and rate, wastage, and the audit log. Each report has a CSV export.


## Install

1. Install Docker Desktop (Windows 10/11 with WSL2, macOS, or Linux) and enable it to start when you sign in.
2. Copy this folder to `C:\KYB` on Windows or `~/KYB` on macOS/Linux. Keep the folder in place so the host copy job can find it.
3. On macOS/Linux, open Terminal in the folder and run `./kyb.sh setup`. On Windows, open PowerShell in `C:\KYB` and run `.\kyb.ps1 setup`.
4. Choose a second-copy folder when prompted. A OneDrive/Google Drive sync folder on a different physical device is recommended. Setup creates the external `kyb_pgdata` Docker volume, applies migrations, and prompts for a password twice without echoing it.
5. Add a desktop shortcut that opens `http://localhost:8080`.
6. Confirm KYB opens and then check `./kyb.sh status` (or `.\kyb.ps1 status`).

Docker publishes the app as `127.0.0.1:${KYB_PORT}:3000`; PostgreSQL has no published port. No firewall rule is needed: the app does not listen on Wi-Fi or the local network. Do not configure router port forwarding, a reverse proxy, or remote access. To use another local port, change `KYB_PORT` in `.env`.

Turn on full-disk encryption on the KYB computer (BitLocker, FileVault, or LUKS), set a login password, and configure the computer to lock after a few minutes idle. Keep the KYB password in a password manager or another safe place. A small UPS is recommended.

### If I'm locked out

1. Forgot the password? On the KYB computer run `./kyb.sh reset-password` (Windows: `.\kyb.ps1 reset-password`). Your business data is not touched.
2. "Too many attempts"? Wait 1 minute, or run `./kyb.sh unlock`.
3. KYB doesn't open at all? Check Docker is running, then run `docker compose up -d` and `./kyb.sh status`. Make sure the address is exactly `http://localhost:8080`.
4. The computer died? Install KYB on a new computer and restore a backup from the second-copy folder (see "Getting my data back").

### Getting my data back

**Restore on the same computer:** run `./kyb.sh restore` to list backups, then pass the chosen file name:

```sh
./kyb.sh restore kyb-2026-12-15-2100.dump
```

Windows:

```powershell
.\kyb.ps1 restore kyb-2026-12-15-2100.dump
```

The restore command checks the checksum and manifest, takes a safety backup, restores to a scratch database, checks its row counts and business totals, and only then swaps databases. The old database remains available as `kyb_before_restore_<time>` until `restore --cleanup` is explicitly run. If a restore fails before the swap, the current database remains in place.

**Restore on a new computer:** install KYB and run `setup`, configure a second-copy folder, copy the selected `.dump`, `.sha256`, and `.manifest.json` files from the old copy folder into the new `KYB/backups` folder, then run `restore <file>`.

Run `./kyb.sh export` (Windows: `.\kyb.ps1 export`) to create a readable CSV and plain-SQL zip. The host copy job also creates one on the first of each month. The CSV files are independently readable in spreadsheet software. The app's **Reports** section also exports the full party ledger, stock history, GST summary, wastage and audit log as CSV.

## Local development

Use the pinned Node version in `.nvmrc`. Run `npm ci`, then `npm run dev`. Local development uses port 8080 by default. `npm run build`, `npm run lint`, `npm run typecheck`, and `npm test` run the production build and checks.

The schema and the initial roles/constraints migration are in `prisma/`. Prisma migrations run only through the tools container as `kyb_owner`. The web app connects as `kyb_app`; the backup process connects with the read-only `kyb_backup` role. `.env` is generated locally by `kyb init-env` and must never be committed.

## Recovery command reference

Run commands using `kyb.sh` on macOS/Linux or `kyb.ps1` on Windows:

| Command | Current behavior |
|---|---|
| `status` | Shows setup state, login wait, last audited backup, and database connectivity |
| `setup` | First-run migration, password setup, required second-copy folder, and initial backup |
| `unlock` | Clears recorded failed login attempts |
| `reset-password` | Sets a new password and increments the session version |
| `logout-all` | Increments the session version |
| `backup` | Makes and checks a custom-format dump, SHA-256 file, and snapshot manifest, then runs the host copy job |
| `verify` | Restores the latest backup to a scratch database and compares row counts and totals |
| `restore` | Lists available backup files; pass a file name to perform a checked restore |
| `restore --cleanup` | Removes previous databases left by successful restore swaps |
| `export` | Writes CSVs for all database tables and key registers, plus a plain SQL dump, into a zip |
| `set-backup-copy <folder>` | Changes the host second-copy folder and reinstalls its scheduled copy job |
| `init-env` | Generates `.env` with random role passwords and a JWE secret |
| `reset-db-passwords` | Generates new database role passwords on the host, applies them as `kyb_owner`, updates `.env`, and restarts the services |
| `update` | Requires a git checkout: takes a backup, pulls the new code, builds the images, stops the app, runs migrations, and starts it again. On a build or migration failure it starts the previous image and restores the backup |

`upgrade-postgres` (moving to a new PostgreSQL major version) is not available yet; the current image and data folder are pinned. `kyb update` and the database entrypoint refuse to start if the image version differs from the data folder version.

## Data safety notes

- The live database is kept in the external Docker volume `kyb_pgdata`; `docker compose down` does not remove it.
- **Never uninstall/reset Docker Desktop or use "Clean/Purge data" before verifying a backup and its second copy.** Those actions can delete the live volume.
- Never run `docker compose down -v`, `docker volume rm`, or `docker system prune --volumes`.
- Backups and readable exports are plain files in `backups/` and `exports/`, and are copied to the host folder selected during setup. They are not encrypted by KYB.
- The database is configured for checksums and durable commits. The app binds only to localhost; it uses plain HTTP because the connection does not leave the computer.

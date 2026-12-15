# Local PostgreSQL Setup (ecowatch1, admin1, esp1)

This guide sets up the **single local PostgreSQL database** used by the EcoWatch backend and all three apps:

- **ecowatch1** (resident app)
- **admin1** (admin app)
- **esp1** (ESP/personnel app)

All three apps talk to the same backend API, and the backend reads/writes the same PostgreSQL database.

## How it fits together

- Database config/target selection: `src/config/database.js`, `src/config/db.js`
- Server entry point: `server.js` (health check reports DB target/storage)
- Environment template: `.env.example`
- Local DB restore script: `scripts/restore-local-db.js`
- Schema/migrations: `database/migrations/` (full schema: `database/migrations/supabase-schema-only.sql`, incremental SQL: `database/migrations/sql/`)

The backend uses these tables/areas (among others): `residents`, `admins`, `personnel_accounts`, `reports`, notifications, cleaning teams, vehicles, history, etc.

## 1) Prerequisites

- Node.js + npm
- PostgreSQL installed locally (includes `psql`, `createdb`, `dropdb`, `pg_restore`)
- A PostgreSQL user/password (examples below use `postgres`)

## 2) Create the local database

Create a database named `ecowatch` (you can use another name, just match it in `.env`):

```powershell
psql -U postgres -h localhost -p 5432 -c "CREATE DATABASE ecowatch;"
```

If `psql` prompts for a password, enter your local Postgres password.

## 3) Configure `.env`

Copy the example env file if you don't already have one:

```powershell
Copy-Item .env.example .env
```

Set these values in `.env` (minimum for local setup):

```env
HOST=0.0.0.0
PORT=5000

# Local PostgreSQL target (preferred by the backend)
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/ecowatch

# Optional hosted fallback (not used when DATABASE_URL is set)
# SUPABASE_DATABASE_URL=...

JWT_SECRET=change_this_to_a_real_secret

# Local image storage (no Cloudinary required)
IMAGE_STORAGE_PROVIDER=local

# Local-friendly registration (no OTP/Resend/Firebase verification required)
REGISTRATION_REQUIRES_VERIFICATION=false
```

Notes:
- `DATABASE_URL` is preferred over `SUPABASE_DATABASE_URL` (`src/config/database.js`).
- SSL is automatically disabled for localhost/local hosts.
- `REGISTRATION_REQUIRES_VERIFICATION=false` is the easiest local mode (no email verification dependency). Set to `true` only if you also configure the email/Firebase flow.

## 4) Load the schema/data

Use **one** of the options below.

### Option A (recommended): restore from a `.dump` file

If you have a PostgreSQL custom-format dump (`.dump`), restore it with:

```powershell
npm run db:restore -- path\to\ecowatch.dump
```

What `scripts/restore-local-db.js` does:
- refuses to run against a remote host (local safety check)
- drops and recreates the target local DB by default (use `--keep` to keep it)
- restores with `--no-owner --no-acl`
- restores the `public` schema by default (works well for dumps taken from hosted Postgres/Supabase)

Useful flags:
- `--keep` = do not drop the existing DB first
- `--schema=public` (default behavior) or `--schema=public,other`
- `--all` = restore everything in the dump (only use on a server that supports provider-specific extensions/schemas)

### Option B: fresh DB from schema SQL (no dump)

If you do not have a dump, load the schema-only SQL:

```powershell
psql -U postgres -h localhost -p 5432 -d ecowatch -f database\migrations\supabase-schema-only.sql
```

Then run migrations (next section) to make sure incremental changes are applied.

## 5) Run migrations (idempotent)

After restoring/loading the schema, run migrations. These are safe to rerun.

Baseline migrations (recommended):

```powershell
npm run migrate:admin-identifiers
npm run migrate:personnel
npm run migrate:report-assignments
npm run migrate:admin-account-activity
npm run migrate:resident-account-activity
npm run migrate:resident-notifications
npm run migrate:waste-scale
```

Depending on the features/data your environment needs, you may also run others (see `package.json` scripts), for example:

```powershell
npm run migrate:personnel-assignments
npm run migrate:vehicles
npm run migrate:report-note-channels
npm run migrate:admin-history
npm run migrate:firebase-email-verification
npm run migrate:contact-information
npm run migrate:report-clusters
npm run migrate:cluster-activity
```

Tip: check `database/migrations/sql/` for the exact SQL each migration applies.

## 6) Install and start the backend

```powershell
npm install
npm run dev
```

By default the server binds to `HOST=0.0.0.0` and `PORT=5000` (see `server.js`), so it is reachable from:
- your PC (`localhost`)
- Android emulator (`10.0.2.2`)
- a physical phone on the same network (your PC LAN IP)

## 7) Verify the setup

Health check:

```powershell
curl http://localhost:5000/api/health
```

Expected fields include:
- `"status": "UP"`
- `"database": "CONNECTED"`
- `"databaseTarget": "LOCAL_POSTGRES"` (when using local `DATABASE_URL`)
- `"imageStorage": "LOCAL_DISK"` (when `IMAGE_STORAGE_PROVIDER=local`)

You can also run the DB test script:

```powershell
npm run db:test
```

## 8) Connect the 3 apps to this backend

Use the same backend URL for all apps (they share the same DB through the API):

- **Android emulator:** `http://10.0.2.2:5000/api/`
- **Physical phone (same Wi-Fi/LAN):** `http://<your-pc-lan-ip>:5000/api/`

The backend prints reachable LAN URLs when it starts. For a physical phone, also allow inbound TCP port `5000` through Windows Firewall.

### App-specific notes

- **ecowatch1 (resident app)**
  - Uses resident/auth/report/notification endpoints.
  - For local testing, `REGISTRATION_REQUIRES_VERIFICATION=false` lets accounts be created without OTP/email verification.

- **admin1 (admin app)**
  - Uses admin endpoints under `/api/admin/*`.
  - Admin accounts must already exist in the `admins` table (or be created by your existing admin provisioning process).

- **esp1 (ESP/personnel app)**
  - Uses personnel endpoints (login: `POST /api/personnel/login`).
  - Personnel accounts are `PERS-XXXX` records in `personnel_accounts`.
  - Personnel accounts are created by an admin (e.g. `POST /api/admin/personnel`), not by public self-registration.

## Troubleshooting

- **`DATABASE_URL ... required` / DB connection error**
  - Confirm PostgreSQL is running and `.env` `DATABASE_URL` points to the correct local DB/user/password.

- **Backend connects to the wrong database**
  - `DATABASE_URL` overrides `SUPABASE_DATABASE_URL`. Check which one is set.

- **`pg_restore` / `createdb` not found**
  - Add PostgreSQL `bin` to `PATH`, or set `PG_BIN` to that directory before running the restore script.

- **Restore fails on provider-specific extensions/schemas**
  - Use the default restore (public schema only). Only use `--all` on a server that supports the dumped extensions.

- **Phone cannot reach backend**
  - Use your PC LAN IP (not `localhost`), confirm same network, and allow port `5000` in Windows Firewall.

- **Need a clean reset**
  - Re-run `npm run db:restore -- path\to\ecowatch.dump` (drops/recreates by default), then rerun migrations if needed.

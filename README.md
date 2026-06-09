# TableFlow

Multi-tenant restaurant **QR ordering SaaS**. Customers scan a table QR code, browse the menu,
and order from their phone; restaurant managers watch orders flow in on a real-time dashboard; the
TableFlow implementation team manages tenants from a super-admin panel.

This repository is a **pnpm + TypeScript monorepo**.

## Structure

```
apps/
  customer-app    Next.js 14 (app router) — web app customers open after scanning a QR code
  manager-app     Next.js 14 (app router) — real-time dashboard for restaurant managers
  admin-panel     Next.js 14 (app router) — super-admin for the TableFlow implementation team
packages/
  api             Fastify REST + WebSocket API server
  db              PostgreSQL schema, migrations & seed (node-postgres + a small SQL runner)
  shared          Shared TypeScript types, constants, and utilities (@tableflow/shared)
infra/
  docker-compose.yml   Local dev datastores: PostgreSQL + Redis
```

| Service       | Port | Notes                          |
| ------------- | ---- | ------------------------------ |
| customer-app  | 3000 | Next.js (host)                 |
| manager-app   | 3001 | Next.js (host)                 |
| admin-panel   | 3002 | Next.js (host)                 |
| api           | 4000 | Fastify REST + WebSocket (host)|
| postgres      | 5432 | PostgreSQL 15 (Docker)         |
| redis         | 6379 | Redis 7 (Docker)               |

The datastores run in Docker; the apps and API run on the host via pnpm. Local DB credentials:
`tableflow` / `localdev`, database `tableflow_dev`
(`DATABASE_URL=postgres://tableflow:localdev@localhost:5432/tableflow_dev`).

## Prerequisites

- **Node.js >= 20**
- **pnpm >= 9** — run via `corepack pnpm@9.15.0 …`, or `corepack enable pnpm` once (needs an
  elevated shell on Windows) to get a plain `pnpm`.
- **Docker** (for Postgres + Redis)
- **make** — optional but recommended. On Windows run it from **Git Bash** or **WSL**
  (the recipes use a POSIX shell).

## Quick start (with make)

```bash
make setup    # install deps, create .env files, start Postgres+Redis, migrate, seed
make dev      # run all apps + API in parallel
```

`make setup` is idempotent — existing `.env` files and applied migrations are left untouched.

## Manual setup (without make)

```bash
# 1. Install workspace dependencies
corepack pnpm@9.15.0 install

# 2. Create env files (copy each example, then edit as needed)
cp .env.example .env
cp packages/api/.env.example          packages/api/.env
cp apps/customer-app/.env.example     apps/customer-app/.env.local
cp apps/manager-app/.env.example      apps/manager-app/.env.local
cp apps/admin-panel/.env.example      apps/admin-panel/.env.local

# 3. Start the datastores (waits until healthy)
docker compose -f infra/docker-compose.yml up -d --wait

# 4. Apply migrations
DATABASE_URL=postgres://tableflow:localdev@localhost:5432/tableflow_dev \
  corepack pnpm@9.15.0 --filter @tableflow/db migrate

# 5. Load demo data
docker compose -f infra/docker-compose.yml exec -T postgres \
  psql -U tableflow -d tableflow_dev -v ON_ERROR_STOP=1 < packages/db/seed.sql

# 6. Run everything
corepack pnpm@9.15.0 dev
```

Run a single workspace: `pnpm dev:customer`, `pnpm dev:manager`, `pnpm dev:admin`, `pnpm dev:api`.

## Make targets

| Target            | What it does                                              |
| ----------------- | --------------------------------------------------------- |
| `make setup`      | Install deps, create `.env` files, start DB+Redis, migrate, seed |
| `make dev`        | Run all apps + API in parallel (on the host)              |
| `make up`         | Start Postgres + Redis                                    |
| `make down`       | Stop Postgres + Redis                                     |
| `make db-migrate` | Apply pending SQL migrations                              |
| `make db-seed`    | Load demo data (`packages/db/seed.sql`)                   |
| `make db-reset`   | Drop schema, re-migrate, re-seed (**destroys local data**) |

## Demo data

`make db-seed` loads one tenant **Spice Garden** (`spice-garden`) with a **Koramangala, Bangalore**
outlet, 6 tables (QR tokens `t1x2k`…`t6x7s`), and a small menu (Starters / Main Course / Drinks).

## Environment variables

| File                                | Key vars                                            |
| ----------------------------------- | --------------------------------------------------- |
| `packages/api/.env`                 | `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `RESEND_API_KEY`, `PORT` |
| `apps/customer-app/.env.local`      | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`         |
| `apps/manager-app/.env.local`       | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`         |
| `apps/admin-panel/.env.local`       | `NEXT_PUBLIC_API_URL`, `ADMIN_SECRET`               |

> **Status:** scaffold + local dev environment. Minimal feature code so far.

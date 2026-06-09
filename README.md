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
  db              PostgreSQL schema & migrations (node-postgres + db-migrate)
  shared          Shared TypeScript types, constants, and utilities (@tableflow/shared)
infra/
  docker-compose.yml   Local dev: postgres, redis, api, and all three apps
```

| Service       | Port | Notes                          |
| ------------- | ---- | ------------------------------ |
| customer-app  | 3000 | Next.js                        |
| manager-app   | 3001 | Next.js                        |
| admin-panel   | 3002 | Next.js                        |
| api           | 4000 | Fastify REST + WebSocket       |
| postgres      | 5432 | PostgreSQL 16                  |
| redis         | 6379 | Redis 7                        |

## Prerequisites

- Node.js >= 20
- pnpm >= 9 (`corepack enable pnpm`, or run via `corepack pnpm@9.15.0 ...`)
- Docker (for the local Postgres + Redis stack)

## Getting started

```bash
# 1. Install all workspace dependencies
pnpm install

# 2. Copy env defaults
cp .env.example .env

# 3. Start Postgres + Redis (and optionally the whole stack)
pnpm docker:up

# 4. Run database migrations
pnpm db:migrate

# 5. Run everything in dev (parallel)
pnpm dev
```

Or run a single workspace: `pnpm dev:customer`, `pnpm dev:manager`, `pnpm dev:admin`, `pnpm dev:api`.

## Workspace scripts

| Script             | What it does                                |
| ------------------ | ------------------------------------------- |
| `pnpm dev`         | Run all apps + api in parallel              |
| `pnpm build`       | Build every workspace                       |
| `pnpm lint`        | Lint every workspace                        |
| `pnpm typecheck`   | Type-check every workspace                  |
| `pnpm db:migrate`  | Apply pending DB migrations                 |
| `pnpm docker:up`   | Start the local Docker stack                |

> **Status:** scaffold only. No feature code yet — structure, configs, and dependencies.

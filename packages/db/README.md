# @tableflow/db

PostgreSQL access layer for TableFlow: a shared [node-postgres](https://node-postgres.com/) connection
pool plus a minimal forward-only SQL migration runner.

## Exports

```ts
import { pool, query, closePool } from "@tableflow/db";

const { rows } = await query("SELECT * FROM tenants WHERE slug = $1", [slug]);
```

- `pool` — singleton `pg.Pool` (reads `DATABASE_URL`)
- `query(text, params)` — convenience wrapper around `pool.query`
- `closePool()` — graceful shutdown

## Migrations

Migrations are plain `.sql` files in `migrations/`, named with a zero-padded numeric prefix
(`001_initial_schema.sql`, `002_...`). The runner (`src/migrate.ts`) applies each pending file
in lexical order, inside a transaction, and records it in a `_migrations` table so it runs once.

```bash
# Apply all pending migrations
pnpm --filter @tableflow/db migrate
```

To add a migration, create the next numbered file (e.g. `migrations/002_add_x.sql`) and run `migrate`.
The runner is **forward-only** — write a new migration to change the schema rather than editing an
applied one.

> `DATABASE_URL` must be set in the environment (see root `.env.example`).

## Schema

The initial migration (`001_initial_schema.sql`) creates the core multi-tenant tables:
`tenants`, `outlets`, `tables`, `menu_categories`, `menu_items`, `guests`, `sessions`,
`orders`, `order_items`, and `receipts`. The hierarchy is **tenant → outlet → everything else**,
with FK indexes throughout and composite `(outlet_id, status)` indexes on `orders` and `sessions`.
An `updated_at` trigger keeps `orders.updated_at` current.

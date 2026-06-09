import pg from "pg";
import { config } from "../config.js";

const { Pool } = pg;

/** Shared PostgreSQL connection pool for the API. */
export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: Number(process.env.PG_POOL_MAX ?? 10),
});

/**
 * Typed query helper.
 *
 * @example
 * const rows = await query<MenuItemRow>(
 *   "SELECT * FROM menu_items WHERE outlet_id = $1",
 *   [outletId],
 * );
 */
export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: ReadonlyArray<unknown>,
): Promise<T[]> {
  const result = await pool.query<T>(text, params as unknown[]);
  return result.rows;
}

/** Run a query expecting at most one row; returns `null` when none found. */
export async function queryOne<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: ReadonlyArray<unknown>,
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/** Run a set of statements inside a single transaction. */
export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/** Close the pool (called on graceful shutdown). */
export async function closeDb(): Promise<void> {
  await pool.end();
}

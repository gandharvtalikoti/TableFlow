import pg from "pg";

const { Pool } = pg;

/**
 * Shared PostgreSQL connection pool for TableFlow services.
 *
 * Reads `DATABASE_URL` from the environment. Import the singleton `pool`
 * (or call `query`) from any server-side workspace.
 */
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX ?? 10),
});

/** Convenience helper around `pool.query`. */
export function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params as never[]);
}

/** Gracefully close the pool (call on process shutdown). */
export async function closePool(): Promise<void> {
  await pool.end();
}

export type { Pool, PoolClient, QueryResult } from "pg";

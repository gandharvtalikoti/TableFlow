import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { query } from "../lib/db.js";
import type { JwtUser } from "../types/index.js";

export interface Fixture {
  tenantId: string;
  outletId: string;
  tableId: string;
  token: string;
  categoryId: string;
  item1Id: string;
  item2Id: string;
  /** A signed manager (owner) JWT scoped to this fixture's tenant/outlet. */
  managerToken: string;
}

/** Insert a self-contained tenant → outlet → table → category → 2 items. */
export async function createFixture(app: FastifyInstance): Promise<Fixture> {
  const tenantId = randomUUID();
  const outletId = randomUUID();
  const tableId = randomUUID();
  const categoryId = randomUUID();
  const item1Id = randomUUID();
  const item2Id = randomUUID();
  const token = `t${randomUUID().replace(/-/g, "")}`.slice(0, 12);

  await query(`INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3)`, [
    tenantId,
    "Test Resto",
    `test-${tenantId.slice(0, 8)}`,
  ]);
  await query(`INSERT INTO outlets (id, tenant_id, name, gst_rate) VALUES ($1, $2, $3, 5)`, [
    outletId,
    tenantId,
    "Test Outlet",
  ]);
  await query(`INSERT INTO tables (id, outlet_id, table_number, token) VALUES ($1, $2, $3, $4)`, [
    tableId,
    outletId,
    "1",
    token,
  ]);
  await query(
    `INSERT INTO menu_categories (id, outlet_id, name, display_order, is_active)
     VALUES ($1, $2, 'Mains', 1, true)`,
    [categoryId, outletId],
  );
  await query(
    `INSERT INTO menu_items (id, category_id, outlet_id, name, price, availability, is_veg, display_order)
     VALUES ($1, $2, $3, 'Paneer Tikka', 280, 'available', true, 1)`,
    [item1Id, categoryId, outletId],
  );
  await query(
    `INSERT INTO menu_items (id, category_id, outlet_id, name, price, availability, is_veg, display_order)
     VALUES ($1, $2, $3, 'Chicken 65', 320, 'available', false, 2)`,
    [item2Id, categoryId, outletId],
  );

  const managerToken = app.jwt.sign(
    {
      managerId: randomUUID(),
      sub: randomUUID(),
      tenantId,
      outletIds: [outletId],
      role: "owner",
    } as unknown as JwtUser,
    { expiresIn: "1h" },
  );

  return { tenantId, outletId, tableId, token, categoryId, item1Id, item2Id, managerToken };
}

/** Remove a fixture (cascades to outlet/tables/menu/sessions/orders/receipts). */
export async function destroyFixture(tenantId: string): Promise<void> {
  await query(`DELETE FROM tenants WHERE id = $1`, [tenantId]);
}

/** Subscribe to a Redis channel and collect every JSON message published to it. */
export async function collectChannel(channel: string): Promise<{
  messages: Array<Record<string, unknown>>;
  stop: () => Promise<unknown>;
}> {
  const sub = new Redis(config.redisUrl);
  const messages: Array<Record<string, unknown>> = [];
  await sub.subscribe(channel);
  sub.on("message", (_chan, raw) => {
    try {
      messages.push(JSON.parse(raw) as Record<string, unknown>);
    } catch {
      /* ignore non-JSON */
    }
  });
  return { messages, stop: () => sub.quit() };
}

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

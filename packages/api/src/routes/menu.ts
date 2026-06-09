import type { FastifyPluginAsync, FastifySchema } from "fastify";
import { query, queryOne } from "../lib/db.js";
import { redis, pub } from "../lib/redis.js";
import { AppError } from "../lib/errors.js";
import { ok } from "../types/index.js";

// -----------------------------------------------------------------------------
// Constants & helpers
// -----------------------------------------------------------------------------

const AVAILABILITY = [
  "available",
  "out_of_stock",
  "limited",
  "scheduled_off",
  "hidden",
] as const;
type Availability = (typeof AVAILABILITY)[number];

const MENU_CACHE_TTL_SECONDS = 30;
const menuCacheKey = (outletId: string) => `menu:${outletId}`;
const availabilityChannel = (outletId: string) => `avail:${outletId}`;

async function invalidateMenuCache(outletId: string): Promise<void> {
  await redis.del(menuCacheKey(outletId));
}

/** Ensure the outlet exists and belongs to the given tenant, or throw. */
async function assertOutletOwnership(outletId: string, tenantId: string): Promise<void> {
  const outlet = await queryOne<{ tenant_id: string }>(
    "SELECT tenant_id FROM outlets WHERE id = $1",
    [outletId],
  );
  if (!outlet) throw AppError.notFound("Outlet not found");
  if (outlet.tenant_id !== tenantId) {
    throw AppError.unauthorized("Outlet does not belong to your tenant");
  }
}

/** Ensure the category exists within the outlet, or throw. */
async function assertCategoryInOutlet(categoryId: string, outletId: string): Promise<void> {
  const category = await queryOne<{ id: string }>(
    "SELECT id FROM menu_categories WHERE id = $1 AND outlet_id = $2",
    [categoryId, outletId],
  );
  if (!category) throw AppError.validation("Category does not belong to this outlet");
}

// -----------------------------------------------------------------------------
// Row types & mappers
// -----------------------------------------------------------------------------

interface CategoryRow {
  id: string;
  name: string;
  display_order: number;
  is_active: boolean;
}

interface MenuItemRow {
  id: string;
  category_id: string;
  outlet_id: string;
  name: string;
  description: string | null;
  price: string; // numeric comes back as string from pg
  image_url: string | null;
  is_veg: boolean | null;
  availability: Availability;
  quantity_remaining: number | null;
  available_from: string | null;
  available_until: string | null;
  display_order: number;
  created_at: string;
}

/** Public-facing item shape (subset). */
function toPublicItem(row: MenuItemRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    price: Number(row.price),
    image_url: row.image_url,
    is_veg: row.is_veg,
    availability: row.availability,
    quantity_remaining: row.quantity_remaining,
  };
}

/** Full item shape (manager-facing). */
function toFullItem(row: MenuItemRow) {
  return { ...row, price: Number(row.price) };
}

// -----------------------------------------------------------------------------
// Validation schemas
// -----------------------------------------------------------------------------

const outletParamsSchema = {
  type: "object",
  required: ["outletId"],
  properties: { outletId: { type: "string", format: "uuid" } },
} as const;

const itemParamsSchema = {
  type: "object",
  required: ["outletId", "itemId"],
  properties: {
    outletId: { type: "string", format: "uuid" },
    itemId: { type: "string", format: "uuid" },
  },
} as const;

const createCategorySchema: FastifySchema = {
  params: outletParamsSchema,
  body: {
    type: "object",
    additionalProperties: false,
    required: ["name"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 255 },
      display_order: { type: "integer", minimum: 0 },
    },
  },
};

const itemBodyProps = {
  category_id: { type: "string", format: "uuid" },
  name: { type: "string", minLength: 1, maxLength: 255 },
  description: { type: ["string", "null"], maxLength: 2000 },
  price: { type: "number", minimum: 0 },
  image_url: { type: ["string", "null"], maxLength: 2048 },
  is_veg: { type: "boolean" },
  availability: { type: "string", enum: AVAILABILITY },
  quantity_remaining: { type: ["integer", "null"], minimum: 0 },
  available_from: { type: ["string", "null"] },
  available_until: { type: ["string", "null"] },
  display_order: { type: "integer", minimum: 0 },
} as const;

const createItemSchema: FastifySchema = {
  params: outletParamsSchema,
  body: {
    type: "object",
    additionalProperties: false,
    required: ["category_id", "name", "price"],
    properties: itemBodyProps,
  },
};

const updateItemSchema: FastifySchema = {
  params: itemParamsSchema,
  body: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    properties: itemBodyProps,
  },
};

const updateAvailabilitySchema: FastifySchema = {
  params: itemParamsSchema,
  body: {
    type: "object",
    additionalProperties: false,
    required: ["availability"],
    properties: {
      availability: { type: "string", enum: AVAILABILITY },
      quantity_remaining: { type: ["integer", "null"], minimum: 0 },
    },
  },
};

// -----------------------------------------------------------------------------
// Body / params types
// -----------------------------------------------------------------------------

interface OutletParams {
  outletId: string;
}
interface ItemParams extends OutletParams {
  itemId: string;
}

interface CreateCategoryBody {
  name: string;
  display_order?: number;
}

interface ItemBody {
  category_id?: string;
  name?: string;
  description?: string | null;
  price?: number;
  image_url?: string | null;
  is_veg?: boolean;
  availability?: Availability;
  quantity_remaining?: number | null;
  available_from?: string | null;
  available_until?: string | null;
  display_order?: number;
}

interface UpdateAvailabilityBody {
  availability: Availability;
  quantity_remaining?: number | null;
}

/** Columns a manager may set on a menu item (whitelist for dynamic updates). */
const UPDATABLE_ITEM_COLUMNS = [
  "category_id",
  "name",
  "description",
  "price",
  "image_url",
  "is_veg",
  "availability",
  "quantity_remaining",
  "available_from",
  "available_until",
  "display_order",
] as const;

// -----------------------------------------------------------------------------
// Plugin
// -----------------------------------------------------------------------------

const menuRoutes: FastifyPluginAsync = async (app) => {
  // ---------------------------------------------------------------------------
  // PUBLIC — full menu grouped by category (cached 30s)
  // ---------------------------------------------------------------------------
  app.get<{ Params: OutletParams }>(
    "/api/outlets/:outletId/menu",
    { schema: { params: outletParamsSchema } },
    async (request) => {
      const { outletId } = request.params;
      const cacheKey = menuCacheKey(outletId);

      const cached = await redis.get(cacheKey);
      if (cached) {
        return ok(JSON.parse(cached) as unknown);
      }

      const categories = await query<CategoryRow>(
        `SELECT id, name, display_order
           FROM menu_categories
          WHERE outlet_id = $1 AND is_active = true
          ORDER BY display_order ASC, name ASC`,
        [outletId],
      );

      // Non-hidden items that are currently within their scheduled window (if any).
      const items = await query<MenuItemRow>(
        `SELECT id, category_id, outlet_id, name, description, price, image_url,
                is_veg, availability, quantity_remaining, available_from,
                available_until, display_order, created_at
           FROM menu_items
          WHERE outlet_id = $1
            AND availability <> 'hidden'
            AND (available_from IS NULL OR available_from <= LOCALTIME)
            AND (available_until IS NULL OR available_until >= LOCALTIME)
          ORDER BY display_order ASC, name ASC`,
        [outletId],
      );

      const itemsByCategory = new Map<string, MenuItemRow[]>();
      for (const item of items) {
        const list = itemsByCategory.get(item.category_id) ?? [];
        list.push(item);
        itemsByCategory.set(item.category_id, list);
      }

      const data = {
        categories: categories.map((c) => ({
          id: c.id,
          name: c.name,
          display_order: c.display_order,
          items: (itemsByCategory.get(c.id) ?? []).map(toPublicItem),
        })),
      };

      await redis.set(cacheKey, JSON.stringify(data), "EX", MENU_CACHE_TTL_SECONDS);
      return ok(data);
    },
  );

  // ---------------------------------------------------------------------------
  // MANAGER — list all items (including hidden), full fields
  // ---------------------------------------------------------------------------
  app.get<{ Params: OutletParams }>(
    "/api/outlets/:outletId/menu/items",
    { preHandler: app.verifyManager, schema: { params: outletParamsSchema } },
    async (request) => {
      const { outletId } = request.params;
      await assertOutletOwnership(outletId, request.user.tenantId);

      const items = await query<MenuItemRow>(
        `SELECT id, category_id, outlet_id, name, description, price, image_url,
                is_veg, availability, quantity_remaining, available_from,
                available_until, display_order, created_at
           FROM menu_items
          WHERE outlet_id = $1
          ORDER BY display_order ASC, name ASC`,
        [outletId],
      );
      return ok({ items: items.map(toFullItem) });
    },
  );

  // ---------------------------------------------------------------------------
  // MANAGER — create category
  // ---------------------------------------------------------------------------
  app.post<{ Params: OutletParams; Body: CreateCategoryBody }>(
    "/api/outlets/:outletId/menu/categories",
    { preHandler: app.verifyManager, schema: createCategorySchema },
    async (request, reply) => {
      const { outletId } = request.params;
      await assertOutletOwnership(outletId, request.user.tenantId);

      const { name, display_order = 0 } = request.body;
      const category = await queryOne<CategoryRow>(
        `INSERT INTO menu_categories (outlet_id, name, display_order)
         VALUES ($1, $2, $3)
         RETURNING id, name, display_order, is_active`,
        [outletId, name, display_order],
      );

      await invalidateMenuCache(outletId);
      return reply.status(201).send(ok({ category }));
    },
  );

  // ---------------------------------------------------------------------------
  // MANAGER — create item
  // ---------------------------------------------------------------------------
  app.post<{ Params: OutletParams; Body: ItemBody }>(
    "/api/outlets/:outletId/menu/items",
    { preHandler: app.verifyManager, schema: createItemSchema },
    async (request, reply) => {
      const { outletId } = request.params;
      await assertOutletOwnership(outletId, request.user.tenantId);

      const body = request.body;
      await assertCategoryInOutlet(body.category_id as string, outletId);

      const item = await queryOne<MenuItemRow>(
        `INSERT INTO menu_items
           (outlet_id, category_id, name, description, price, image_url, is_veg,
            availability, quantity_remaining, available_from, available_until, display_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7,
                 COALESCE($8, 'available'), $9, $10, $11, COALESCE($12, 0))
         RETURNING id, category_id, outlet_id, name, description, price, image_url,
                   is_veg, availability, quantity_remaining, available_from,
                   available_until, display_order, created_at`,
        [
          outletId,
          body.category_id,
          body.name,
          body.description ?? null,
          body.price,
          body.image_url ?? null,
          body.is_veg ?? null,
          body.availability ?? null,
          body.quantity_remaining ?? null,
          body.available_from ?? null,
          body.available_until ?? null,
          body.display_order ?? null,
        ],
      );

      await invalidateMenuCache(outletId);
      return reply.status(201).send(ok({ item: item ? toFullItem(item) : null }));
    },
  );

  // ---------------------------------------------------------------------------
  // MANAGER — update item fields
  // ---------------------------------------------------------------------------
  app.patch<{ Params: ItemParams; Body: ItemBody }>(
    "/api/outlets/:outletId/menu/items/:itemId",
    { preHandler: app.verifyManager, schema: updateItemSchema },
    async (request) => {
      const { outletId, itemId } = request.params;
      await assertOutletOwnership(outletId, request.user.tenantId);

      const body = request.body as Record<string, unknown>;
      if (body.category_id !== undefined) {
        await assertCategoryInOutlet(body.category_id as string, outletId);
      }

      const sets: string[] = [];
      const values: unknown[] = [];
      let i = 1;
      for (const column of UPDATABLE_ITEM_COLUMNS) {
        if (body[column] !== undefined) {
          sets.push(`${column} = $${i++}`);
          values.push(body[column]);
        }
      }
      if (sets.length === 0) throw AppError.validation("No updatable fields provided");

      values.push(itemId, outletId);
      const updated = await queryOne<MenuItemRow>(
        `UPDATE menu_items SET ${sets.join(", ")}
          WHERE id = $${i++} AND outlet_id = $${i}
          RETURNING id, category_id, outlet_id, name, description, price, image_url,
                    is_veg, availability, quantity_remaining, available_from,
                    available_until, display_order, created_at`,
        values,
      );
      if (!updated) throw AppError.notFound("Menu item not found");

      await invalidateMenuCache(outletId);
      return ok({ item: toFullItem(updated) });
    },
  );

  // ---------------------------------------------------------------------------
  // MANAGER — update availability (publishes a realtime event)
  // ---------------------------------------------------------------------------
  app.patch<{ Params: ItemParams; Body: UpdateAvailabilityBody }>(
    "/api/outlets/:outletId/menu/items/:itemId/availability",
    { preHandler: app.verifyManager, schema: updateAvailabilitySchema },
    async (request) => {
      const { outletId, itemId } = request.params;
      await assertOutletOwnership(outletId, request.user.tenantId);

      const { availability, quantity_remaining } = request.body;
      const updated = await queryOne<MenuItemRow>(
        `UPDATE menu_items
            SET availability = $1,
                quantity_remaining = COALESCE($2, quantity_remaining)
          WHERE id = $3 AND outlet_id = $4
          RETURNING id, category_id, outlet_id, name, description, price, image_url,
                    is_veg, availability, quantity_remaining, available_from,
                    available_until, display_order, created_at`,
        [availability, quantity_remaining ?? null, itemId, outletId],
      );
      if (!updated) throw AppError.notFound("Menu item not found");

      await pub.publish(
        availabilityChannel(outletId),
        JSON.stringify({ type: "AVAILABILITY_CHANGE", itemId, availability }),
      );
      await invalidateMenuCache(outletId);
      return ok({ item: toFullItem(updated) });
    },
  );

  // ---------------------------------------------------------------------------
  // MANAGER — soft delete (set availability = 'hidden')
  // ---------------------------------------------------------------------------
  app.delete<{ Params: ItemParams }>(
    "/api/outlets/:outletId/menu/items/:itemId",
    { preHandler: app.verifyManager, schema: { params: itemParamsSchema } },
    async (request) => {
      const { outletId, itemId } = request.params;
      await assertOutletOwnership(outletId, request.user.tenantId);

      const deleted = await queryOne<{ id: string }>(
        `UPDATE menu_items SET availability = 'hidden'
          WHERE id = $1 AND outlet_id = $2
          RETURNING id`,
        [itemId, outletId],
      );
      if (!deleted) throw AppError.notFound("Menu item not found");

      await invalidateMenuCache(outletId);
      return ok({ id: deleted.id, deleted: true });
    },
  );
};

export default menuRoutes;

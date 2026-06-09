import type { FastifyPluginAsync, FastifyRequest, FastifySchema } from "fastify";
import { query, queryOne, withTransaction } from "../lib/db.js";
import { redis } from "../lib/redis.js";
import { broadcast, channels } from "../lib/events.js";
import { AppError } from "../lib/errors.js";
import { ok, type JwtUser } from "../types/index.js";

// -----------------------------------------------------------------------------
// Order status state machine
// -----------------------------------------------------------------------------

const ORDER_STATUSES = [
  "pending",
  "accepted",
  "preparing",
  "ready",
  "delivered",
  "cancelled",
] as const;
type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Legal forward transitions (plus cancellation from any non-terminal state). */
const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["delivered"],
  delivered: [],
  cancelled: [],
};

function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

const PAYMENT_METHODS = ["cash", "upi", "card"] as const;
type PaymentMethod = (typeof PAYMENT_METHODS)[number];

const DEFAULT_GST_RATE = 5;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

// -----------------------------------------------------------------------------
// Session token (issued by POST /sessions/start, verified on customer routes)
// -----------------------------------------------------------------------------

interface SessionTokenPayload {
  sessionId: string;
  outletId: string;
  tableId: string;
}

/**
 * Verify a customer session JWT and ensure it matches the `:sessionId` route param.
 * Throws UNAUTHORIZED otherwise. Returns the decoded payload.
 */
async function requireSession(request: FastifyRequest): Promise<SessionTokenPayload> {
  try {
    await request.jwtVerify();
  } catch {
    throw AppError.unauthorized("Invalid or missing session token");
  }
  const payload = request.user as unknown as Partial<SessionTokenPayload>;
  const params = request.params as { sessionId?: string };
  if (!payload.sessionId || !payload.outletId) {
    throw AppError.unauthorized("A session token is required");
  }
  if (params.sessionId && payload.sessionId !== params.sessionId) {
    throw AppError.unauthorized("Session token does not match this session");
  }
  return payload as SessionTokenPayload;
}

// -----------------------------------------------------------------------------
// Validation schemas
// -----------------------------------------------------------------------------

const sessionParamsSchema = {
  type: "object",
  required: ["sessionId"],
  properties: { sessionId: { type: "string", format: "uuid" } },
} as const;

const startSessionSchema: FastifySchema = {
  body: {
    type: "object",
    additionalProperties: false,
    required: ["tableToken", "phone"],
    properties: {
      tableToken: { type: "string", minLength: 1, maxLength: 12 },
      name: { type: "string", maxLength: 255 },
      phone: { type: "string", minLength: 4, maxLength: 15 },
      email: { type: "string", maxLength: 255 },
      partySize: { type: "integer", minimum: 1, maximum: 100 },
    },
  },
};

const placeOrderSchema: FastifySchema = {
  params: sessionParamsSchema,
  body: {
    type: "object",
    additionalProperties: false,
    required: ["items"],
    properties: {
      items: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["menuItemId", "quantity"],
          properties: {
            menuItemId: { type: "string", format: "uuid" },
            quantity: { type: "integer", minimum: 1 },
            notes: { type: "string", maxLength: 200 },
          },
        },
      },
    },
  },
};

const orderStatusSchema: FastifySchema = {
  params: {
    type: "object",
    required: ["orderId"],
    properties: { orderId: { type: "string", format: "uuid" } },
  },
  body: {
    type: "object",
    additionalProperties: false,
    required: ["status"],
    properties: { status: { type: "string", enum: ORDER_STATUSES } },
  },
};

const markPaidSchema: FastifySchema = {
  params: sessionParamsSchema,
  body: {
    type: "object",
    additionalProperties: false,
    required: ["paymentMethod"],
    properties: { paymentMethod: { type: "string", enum: PAYMENT_METHODS } },
  },
};

// -----------------------------------------------------------------------------
// Body / param types
// -----------------------------------------------------------------------------

interface SessionParams {
  sessionId: string;
}
interface StartSessionBody {
  tableToken: string;
  name?: string;
  phone: string;
  email?: string;
  partySize?: number;
}
interface PlaceOrderBody {
  items: Array<{ menuItemId: string; quantity: number; notes?: string }>;
}

interface ReceiptRow {
  id: string;
  session_id: string;
  outlet_id: string;
  subtotal: string;
  gst_rate: string;
  gst_amount: string;
  total: string;
  payment_method: string | null;
  email_sent: boolean;
  created_at: string;
}

// -----------------------------------------------------------------------------
// Plugin
// -----------------------------------------------------------------------------

const orderRoutes: FastifyPluginAsync = async (app) => {
  // ===========================================================================
  // PUBLIC — start a dining session
  // ===========================================================================
  app.post<{ Body: StartSessionBody }>(
    "/api/sessions/start",
    { schema: startSessionSchema },
    async (request, reply) => {
      const { tableToken, name, phone, email, partySize } = request.body;

      const table = await queryOne<{
        id: string;
        table_number: string;
        outlet_id: string;
        is_active: boolean;
        outlet_name: string;
      }>(
        `SELECT t.id, t.table_number, t.outlet_id, t.is_active, o.name AS outlet_name
           FROM tables t
           JOIN outlets o ON o.id = t.outlet_id
          WHERE t.token = $1`,
        [tableToken],
      );
      if (!table) throw AppError.notFound("Table not found for this QR code");
      if (!table.is_active) throw AppError.validation("This table is not currently active");

      const { sessionId } = await withTransaction(async (client) => {
        const active = await client.query(
          `SELECT 1 FROM sessions WHERE table_id = $1 AND status NOT IN ('paid','closed') LIMIT 1`,
          [table.id],
        );
        if ((active.rowCount ?? 0) > 0) {
          throw AppError.conflict("This table already has an active session");
        }

        // Upsert guest by (outlet_id, phone).
        const existing = await client.query<{ id: string }>(
          `SELECT id FROM guests WHERE outlet_id = $1 AND phone = $2 LIMIT 1`,
          [table.outlet_id, phone],
        );
        let guestId: string;
        if (existing.rows[0]) {
          const updated = await client.query<{ id: string }>(
            `UPDATE guests
                SET name = COALESCE($2, name),
                    email = COALESCE($3, email),
                    visit_count = visit_count + 1,
                    last_visited_at = now()
              WHERE id = $1
              RETURNING id`,
            [existing.rows[0].id, name ?? null, email ?? null],
          );
          guestId = updated.rows[0]!.id;
        } else {
          const inserted = await client.query<{ id: string }>(
            `INSERT INTO guests (outlet_id, name, phone, email, visit_count, last_visited_at)
             VALUES ($1, $2, $3, $4, 1, now())
             RETURNING id`,
            [table.outlet_id, name ?? null, phone, email ?? null],
          );
          guestId = inserted.rows[0]!.id;
        }

        const session = await client.query<{ id: string }>(
          `INSERT INTO sessions (table_id, guest_id, outlet_id, party_size, status)
           VALUES ($1, $2, $3, $4, 'active')
           RETURNING id`,
          [table.id, guestId, table.outlet_id, partySize ?? null],
        );
        return { sessionId: session.rows[0]!.id };
      });

      // The session token is dynamically shaped (not a staff JwtUser); cast for signing.
      const sessionToken = app.jwt.sign(
        { sessionId, outletId: table.outlet_id, tableId: table.id } as unknown as JwtUser,
        { expiresIn: "12h" },
      );

      await broadcast(channels.outlet(table.outlet_id), {
        type: "TABLE_OCCUPIED",
        tableId: table.id,
        tableNumber: table.table_number,
      });

      return reply.status(201).send(
        ok({
          sessionId,
          sessionToken,
          tableNumber: table.table_number,
          outletId: table.outlet_id,
          outletName: table.outlet_name,
        }),
      );
    },
  );

  // ===========================================================================
  // CUSTOMER — place an order round
  // ===========================================================================
  app.post<{ Params: SessionParams; Body: PlaceOrderBody }>(
    "/api/sessions/:sessionId/orders",
    { schema: placeOrderSchema },
    async (request, reply) => {
      await requireSession(request);
      const { sessionId } = request.params;
      const { items } = request.body;

      const session = await queryOne<{
        outlet_id: string;
        status: string;
        table_number: string;
      }>(
        `SELECT s.outlet_id, s.status, t.table_number
           FROM sessions s
           JOIN tables t ON t.id = s.table_id
          WHERE s.id = $1`,
        [sessionId],
      );
      if (!session) throw AppError.notFound("Session not found");
      if (session.status === "paid" || session.status === "closed") {
        throw AppError.conflict("This session is already closed");
      }

      // Re-validate every item server-side (existence, outlet, availability, schedule, stock).
      const ids = [...new Set(items.map((i) => i.menuItemId))];
      const menuRows = await query<{
        id: string;
        name: string;
        price: string;
        outlet_id: string;
        availability: string;
        quantity_remaining: number | null;
        in_window: boolean;
      }>(
        `SELECT id, name, price, outlet_id, availability, quantity_remaining,
                (available_from IS NULL OR available_from <= LOCALTIME)
            AND (available_until IS NULL OR available_until >= LOCALTIME) AS in_window
           FROM menu_items
          WHERE id = ANY($1::uuid[])`,
        [ids],
      );
      const byId = new Map(menuRows.map((m) => [m.id, m]));

      const qtyById = new Map<string, number>();
      for (const it of items) {
        qtyById.set(it.menuItemId, (qtyById.get(it.menuItemId) ?? 0) + it.quantity);
      }

      for (const it of items) {
        const m = byId.get(it.menuItemId);
        if (!m) throw AppError.validation(`Unknown menu item: ${it.menuItemId}`);
        if (m.outlet_id !== session.outlet_id) {
          throw AppError.validation(`"${m.name}" does not belong to this outlet`);
        }
        if (
          m.availability === "hidden" ||
          m.availability === "out_of_stock" ||
          m.availability === "scheduled_off"
        ) {
          throw AppError.itemUnavailable(`"${m.name}" is currently unavailable`);
        }
        if (!m.in_window) {
          throw AppError.itemUnavailable(`"${m.name}" is not available at this time`);
        }
        if (
          m.availability === "limited" &&
          m.quantity_remaining !== null &&
          m.quantity_remaining < (qtyById.get(it.menuItemId) ?? 0)
        ) {
          throw AppError.itemUnavailable(`"${m.name}" does not have enough stock remaining`);
        }
      }

      const countRow = await queryOne<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM orders WHERE session_id = $1`,
        [sessionId],
      );
      const round = Number(countRow?.count ?? 0) + 1;

      const orderId = await withTransaction(async (client) => {
        const order = await client.query<{ id: string }>(
          `INSERT INTO orders (session_id, outlet_id, round_number, status)
           VALUES ($1, $2, $3, 'pending')
           RETURNING id`,
          [sessionId, session.outlet_id, round],
        );
        const newOrderId = order.rows[0]!.id;

        const values: unknown[] = [];
        const tuples: string[] = [];
        items.forEach((it, idx) => {
          const b = idx * 5;
          tuples.push(`($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5})`);
          values.push(
            newOrderId,
            it.menuItemId,
            it.quantity,
            byId.get(it.menuItemId)!.price,
            it.notes ?? null,
          );
        });
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price, notes)
           VALUES ${tuples.join(", ")}`,
          values,
        );

        await client.query(`UPDATE sessions SET status = 'ordering' WHERE id = $1`, [sessionId]);
        return newOrderId;
      });

      await broadcast(channels.outlet(session.outlet_id), {
        type: "NEW_ORDER",
        orderId,
        tableNumber: session.table_number,
        round,
        items: items.map((it) => ({
          menuItemId: it.menuItemId,
          name: byId.get(it.menuItemId)!.name,
          quantity: it.quantity,
          notes: it.notes ?? null,
        })),
      });

      return reply.status(201).send(ok({ orderId, status: "pending" }));
    },
  );

  // ===========================================================================
  // CUSTOMER — live order state for a session
  // ===========================================================================
  app.get<{ Params: SessionParams }>(
    "/api/sessions/:sessionId/orders",
    { schema: { params: sessionParamsSchema } },
    async (request) => {
      await requireSession(request);
      const { sessionId } = request.params;

      const orders = await query<{
        id: string;
        round_number: number;
        status: string;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT id, round_number, status, created_at, updated_at
           FROM orders
          WHERE session_id = $1
          ORDER BY round_number ASC`,
        [sessionId],
      );

      const orderIds = orders.map((o) => o.id);
      const itemRows = orderIds.length
        ? await query<{
            order_id: string;
            id: string;
            menu_item_id: string;
            name: string;
            quantity: number;
            unit_price: string;
            notes: string | null;
            status: string;
          }>(
            `SELECT oi.order_id, oi.id, oi.menu_item_id, mi.name, oi.quantity,
                    oi.unit_price, oi.notes, oi.status
               FROM order_items oi
               JOIN menu_items mi ON mi.id = oi.menu_item_id
              WHERE oi.order_id = ANY($1::uuid[])`,
            [orderIds],
          )
        : [];

      const itemsByOrder = new Map<string, unknown[]>();
      for (const r of itemRows) {
        const list = itemsByOrder.get(r.order_id) ?? [];
        list.push({
          id: r.id,
          menuItemId: r.menu_item_id,
          name: r.name,
          quantity: r.quantity,
          unitPrice: Number(r.unit_price),
          notes: r.notes,
          status: r.status,
        });
        itemsByOrder.set(r.order_id, list);
      }

      return ok({
        orders: orders.map((o) => ({
          id: o.id,
          round: o.round_number,
          status: o.status,
          createdAt: o.created_at,
          updatedAt: o.updated_at,
          items: itemsByOrder.get(o.id) ?? [],
        })),
      });
    },
  );

  // ===========================================================================
  // CUSTOMER — request the bill
  // ===========================================================================
  app.post<{ Params: SessionParams }>(
    "/api/sessions/:sessionId/request-bill",
    { schema: { params: sessionParamsSchema } },
    async (request) => {
      await requireSession(request);
      const { sessionId } = request.params;

      const updated = await queryOne<{ outlet_id: string; table_number: string }>(
        `UPDATE sessions s
            SET status = 'bill_requested'
           FROM tables t
          WHERE s.id = $1 AND t.id = s.table_id AND s.status NOT IN ('paid','closed')
          RETURNING s.outlet_id, t.table_number`,
        [sessionId],
      );
      if (!updated) throw AppError.conflict("Session not found or already closed");

      await broadcast(channels.outlet(updated.outlet_id), {
        type: "BILL_REQUESTED",
        sessionId,
        tableNumber: updated.table_number,
      });

      return ok({ sessionId, status: "bill_requested" });
    },
  );

  // ===========================================================================
  // MANAGER — update an order's status
  // ===========================================================================
  app.patch<{ Params: { orderId: string }; Body: { status: OrderStatus } }>(
    "/api/orders/:orderId/status",
    { preHandler: app.verifyManager, schema: orderStatusSchema },
    async (request) => {
      const { orderId } = request.params;
      const { status } = request.body;

      const order = await queryOne<{
        status: OrderStatus;
        session_id: string;
        outlet_id: string;
        tenant_id: string;
      }>(
        `SELECT o.status, o.session_id, o.outlet_id, ot.tenant_id
           FROM orders o
           JOIN outlets ot ON ot.id = o.outlet_id
          WHERE o.id = $1`,
        [orderId],
      );
      if (!order) throw AppError.notFound("Order not found");
      if (order.tenant_id !== request.user.tenantId) {
        throw AppError.unauthorized("Order does not belong to your tenant");
      }
      if (!canTransition(order.status, status)) {
        throw AppError.conflict(`Illegal status transition: ${order.status} → ${status}`);
      }

      await query(`UPDATE orders SET status = $1 WHERE id = $2`, [status, orderId]);

      const event = { type: "ORDER_STATUS", orderId, status };
      await Promise.all([
        broadcast(channels.outlet(order.outlet_id), event),
        broadcast(channels.session(order.session_id), event),
      ]);

      return ok({ orderId, status });
    },
  );

  // ===========================================================================
  // MANAGER — settle a session (mark paid)
  // ===========================================================================
  app.post<{ Params: SessionParams; Body: { paymentMethod: PaymentMethod } }>(
    "/api/sessions/:sessionId/mark-paid",
    { preHandler: app.verifyManager, schema: markPaidSchema },
    async (request) => {
      const { sessionId } = request.params;
      const { paymentMethod } = request.body;

      const session = await queryOne<{
        status: string;
        outlet_id: string;
        guest_id: string | null;
        tenant_id: string;
        gst_rate: string | null;
        table_id: string;
        table_number: string;
      }>(
        `SELECT s.status, s.outlet_id, s.guest_id, ot.tenant_id, ot.gst_rate,
                t.id AS table_id, t.table_number
           FROM sessions s
           JOIN outlets ot ON ot.id = s.outlet_id
           JOIN tables t ON t.id = s.table_id
          WHERE s.id = $1`,
        [sessionId],
      );
      if (!session) throw AppError.notFound("Session not found");
      if (session.tenant_id !== request.user.tenantId) {
        throw AppError.unauthorized("Session does not belong to your tenant");
      }
      if (session.status === "paid" || session.status === "closed") {
        throw AppError.conflict("Session has already been settled");
      }

      const subtotalRow = await queryOne<{ subtotal: string }>(
        `SELECT COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS subtotal
           FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
          WHERE o.session_id = $1 AND o.status <> 'cancelled'`,
        [sessionId],
      );
      const subtotal = round2(Number(subtotalRow?.subtotal ?? 0));
      const gstRate = Number(session.gst_rate ?? DEFAULT_GST_RATE);
      const gstAmount = round2((subtotal * gstRate) / 100);
      const total = round2(subtotal + gstAmount);

      const receipt = await withTransaction(async (client) => {
        const inserted = await client.query<ReceiptRow>(
          `INSERT INTO receipts
             (session_id, outlet_id, subtotal, gst_rate, gst_amount, total, payment_method)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id, session_id, outlet_id, subtotal, gst_rate, gst_amount,
                     total, payment_method, email_sent, created_at`,
          [sessionId, session.outlet_id, subtotal, gstRate, gstAmount, total, paymentMethod],
        );
        await client.query(
          `UPDATE sessions SET status = 'paid', closed_at = now() WHERE id = $1`,
          [sessionId],
        );
        if (session.guest_id) {
          await client.query(
            `UPDATE guests SET total_spend = total_spend + $2 WHERE id = $1`,
            [session.guest_id, total],
          );
        }
        return inserted.rows[0]!;
      });

      await broadcast(channels.outlet(session.outlet_id), {
        type: "TABLE_FREE",
        tableId: session.table_id,
        tableNumber: session.table_number,
        sessionId,
      });

      // Enqueue the receipt email job; consumed by the receipt worker (BLPOP receipts:queue).
      await redis.rpush(
        "receipts:queue",
        JSON.stringify({ sessionId, receiptId: receipt.id }),
      );

      return ok({
        receipt: {
          id: receipt.id,
          sessionId: receipt.session_id,
          outletId: receipt.outlet_id,
          subtotal: Number(receipt.subtotal),
          gstRate: Number(receipt.gst_rate),
          gstAmount: Number(receipt.gst_amount),
          total: Number(receipt.total),
          paymentMethod: receipt.payment_method,
          emailSent: receipt.email_sent,
          createdAt: receipt.created_at,
        },
      });
    },
  );
};

export default orderRoutes;

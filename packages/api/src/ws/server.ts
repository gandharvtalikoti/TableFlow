import type { FastifyPluginAsync } from "fastify";
import type { WebSocket } from "@fastify/websocket";
import { query, queryOne } from "../lib/db.js";
import { sub } from "../lib/redis.js";
import { channels } from "../lib/events.js";
import { ok, type JwtUser } from "../types/index.js";

/**
 * WebSocket server.
 *
 * Connect:
 *   GET /ws?type=customer&sessionId=<uuid>&token=<sessionJWT>
 *   GET /ws?type=manager&outletId=<uuid>&token=<staffJWT>
 *
 * On connect the client is authenticated (JWT in the `token` query param, the
 * same secret used for the REST API), receives a `FULL_RESTORE` snapshot, and is
 * subscribed to a Redis channel. All messages published to that channel are
 * forwarded to the socket. On disconnect the socket is removed from the fan-out.
 *
 * Client-side message types (all JSON `{ type, ... }`):
 *   - FULL_RESTORE       initial snapshot sent on connect (orders / sessions state)
 *   - NEW_ORDER          a new order round was placed            (manager stream)
 *   - ORDER_STATUS       an order's status changed               (both streams)
 *   - AVAILABILITY_CHANGE a menu item's availability changed     (manager stream)
 *   - TABLE_OCCUPIED     a session started on a table            (manager stream)
 *   - TABLE_FREE         a session was settled / table freed     (manager stream)
 *   - BILL_REQUESTED     a customer requested the bill           (manager stream)
 *   - ERROR              auth/validation failure (socket then closes)
 */

const WS_OPEN = 1; // ws.WebSocket.OPEN

// Fan-out registry: Redis channel -> set of subscribed sockets.
// A single shared Redis subscriber (`sub`) is multiplexed across all channels
// (one connection, not one per socket); we ref-count subscriptions per channel.
const channelClients = new Map<string, Set<WebSocket>>();

let bridgeReady = false;

/** Attach the single Redis "message" → WebSocket fan-out handler (once). */
function ensureBridge(): void {
  if (bridgeReady) return;
  bridgeReady = true;
  sub.on("message", (channel: string, message: string) => {
    const clients = channelClients.get(channel);
    if (!clients) return;
    for (const socket of clients) {
      if (socket.readyState === WS_OPEN) socket.send(message);
    }
  });
}

async function addClient(channel: string, socket: WebSocket): Promise<void> {
  let clients = channelClients.get(channel);
  if (!clients) {
    clients = new Set();
    channelClients.set(channel, clients);
    await sub.subscribe(channel); // first client for this channel
  }
  clients.add(socket);
}

async function removeClient(channel: string, socket: WebSocket): Promise<void> {
  const clients = channelClients.get(channel);
  if (!clients) return;
  clients.delete(socket);
  if (clients.size === 0) {
    channelClients.delete(channel);
    await sub.unsubscribe(channel); // last client gone
  }
}

function closeWith(socket: WebSocket, code: number, reason: string): void {
  try {
    socket.send(JSON.stringify({ type: "ERROR", error: reason }));
  } catch {
    /* socket may already be closing */
  }
  socket.close(code, reason);
}

interface SessionTokenPayload {
  sessionId: string;
  outletId: string;
  tableId: string;
}

// -----------------------------------------------------------------------------
// Snapshots
// -----------------------------------------------------------------------------

async function customerSnapshot(sessionId: string): Promise<unknown> {
  const orders = await query<{
    id: string;
    round_number: number;
    status: string;
    created_at: string;
  }>(
    `SELECT id, round_number, status, created_at
       FROM orders WHERE session_id = $1 ORDER BY round_number ASC`,
    [sessionId],
  );
  const orderIds = orders.map((o) => o.id);
  const items = orderIds.length
    ? await query<{ order_id: string; name: string; quantity: number; status: string }>(
        `SELECT oi.order_id, mi.name, oi.quantity, oi.status
           FROM order_items oi JOIN menu_items mi ON mi.id = oi.menu_item_id
          WHERE oi.order_id = ANY($1::uuid[])`,
        [orderIds],
      )
    : [];
  const byOrder = new Map<string, unknown[]>();
  for (const it of items) {
    const list = byOrder.get(it.order_id) ?? [];
    list.push({ name: it.name, quantity: it.quantity, status: it.status });
    byOrder.set(it.order_id, list);
  }
  return {
    sessionId,
    orders: orders.map((o) => ({
      id: o.id,
      round: o.round_number,
      status: o.status,
      createdAt: o.created_at,
      items: byOrder.get(o.id) ?? [],
    })),
  };
}

async function managerSnapshot(outletId: string): Promise<unknown> {
  const sessions = await query<{
    id: string;
    status: string;
    party_size: number | null;
    table_number: string;
  }>(
    `SELECT s.id, s.status, s.party_size, t.table_number
       FROM sessions s JOIN tables t ON t.id = s.table_id
      WHERE s.outlet_id = $1 AND s.status NOT IN ('paid','closed')
      ORDER BY t.table_number ASC`,
    [outletId],
  );
  const orders = await query<{
    id: string;
    session_id: string;
    round_number: number;
    status: string;
    table_number: string;
  }>(
    `SELECT o.id, o.session_id, o.round_number, o.status, t.table_number
       FROM orders o
       JOIN sessions s ON s.id = o.session_id
       JOIN tables t ON t.id = s.table_id
      WHERE o.outlet_id = $1 AND o.status NOT IN ('delivered','cancelled')
      ORDER BY o.created_at ASC`,
    [outletId],
  );
  return {
    outletId,
    sessions: sessions.map((s) => ({
      id: s.id,
      status: s.status,
      partySize: s.party_size,
      tableNumber: s.table_number,
    })),
    orders: orders.map((o) => ({
      id: o.id,
      sessionId: o.session_id,
      round: o.round_number,
      status: o.status,
      tableNumber: o.table_number,
    })),
  };
}

// -----------------------------------------------------------------------------
// Plugin
// -----------------------------------------------------------------------------

interface WsQuery {
  type?: string;
  sessionId?: string;
  outletId?: string;
  token?: string;
}

const websocketRoutes: FastifyPluginAsync = async (app) => {
  ensureBridge();

  app.get<{ Querystring: WsQuery }>(
    "/ws",
    { websocket: true },
    (socket, request) => {
      // The websocket handler is sync; do the async setup in a wrapper.
      void (async () => {
        const { type, sessionId, outletId, token } = request.query;

        if (!token) return closeWith(socket, 4401, "Missing auth token");

        try {
          if (type === "customer") {
            if (!sessionId) return closeWith(socket, 4400, "sessionId is required");
            const payload = app.jwt.verify(token) as unknown as Partial<SessionTokenPayload>;
            if (payload.sessionId !== sessionId) {
              return closeWith(socket, 4401, "Token does not match session");
            }
            const session = await queryOne<{ id: string }>(
              "SELECT id FROM sessions WHERE id = $1",
              [sessionId],
            );
            if (!session) return closeWith(socket, 4404, "Session not found");

            const channel = channels.session(sessionId);
            await addClient(channel, socket);
            socket.on("close", () => void removeClient(channel, socket));
            socket.on("error", () => void removeClient(channel, socket));

            socket.send(
              JSON.stringify({ type: "FULL_RESTORE", ...(await customerSnapshot(sessionId) as object) }),
            );
          } else if (type === "manager") {
            if (!outletId) return closeWith(socket, 4400, "outletId is required");
            const payload = app.jwt.verify(token) as unknown as JwtUser;
            if (payload.role !== "manager" && payload.role !== "owner") {
              return closeWith(socket, 4403, "Manager or owner role required");
            }
            const outlet = await queryOne<{ tenant_id: string }>(
              "SELECT tenant_id FROM outlets WHERE id = $1",
              [outletId],
            );
            if (!outlet) return closeWith(socket, 4404, "Outlet not found");
            if (outlet.tenant_id !== payload.tenantId) {
              return closeWith(socket, 4403, "Outlet does not belong to your tenant");
            }

            const channel = channels.outlet(outletId);
            await addClient(channel, socket);
            socket.on("close", () => void removeClient(channel, socket));
            socket.on("error", () => void removeClient(channel, socket));

            socket.send(
              JSON.stringify({ type: "FULL_RESTORE", ...(await managerSnapshot(outletId) as object) }),
            );
          } else {
            return closeWith(socket, 4400, "Invalid connection type (expected 'customer' or 'manager')");
          }
        } catch (err) {
          app.log.warn({ err }, "ws connection rejected");
          closeWith(socket, 4401, "Authentication failed");
        }
      })();
    },
  );

  // Connected client count per channel (outlet:* / session:*).
  app.get("/ws/health", async () => {
    const perChannel: Record<string, number> = {};
    let total = 0;
    for (const [channel, clients] of channelClients) {
      perChannel[channel] = clients.size;
      total += clients.size;
    }
    return ok({ totalClients: total, channels: perChannel });
  });
};

export default websocketRoutes;

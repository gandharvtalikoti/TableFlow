import type { FastifyInstance } from "fastify";

/**
 * Register WebSocket endpoints.
 *
 * Real-time order events (`order:round:placed`, `order:round:confirmed`,
 * `order:round:ready`) will be broadcast over rooms named
 * `restaurant:{restaurantId}:{role}` and `table:{restaurantId}:{tableId}`.
 */
export async function registerWebsocket(app: FastifyInstance): Promise<void> {
  app.get("/ws", { websocket: true }, (socket /* , req */) => {
    socket.on("message", (raw: Buffer) => {
      // Echo placeholder — real event routing lands with feature work.
      socket.send(raw.toString());
    });
  });
}

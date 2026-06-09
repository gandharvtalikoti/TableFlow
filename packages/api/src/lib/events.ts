import { pub } from "./redis.js";

/**
 * Redis pub/sub channels used to fan realtime events out to WebSocket clients.
 *
 * - `outlet:{outletId}`   — manager-facing stream (orders, tables, availability).
 * - `session:{sessionId}` — customer-facing stream for a single dining session.
 *
 * The WebSocket server (`ws/server.ts`) subscribes to these channels and forwards
 * each message to the connected clients.
 */
export const channels = {
  outlet: (outletId: string) => `outlet:${outletId}`,
  session: (sessionId: string) => `session:${sessionId}`,
} as const;

export interface WsEvent {
  type: string;
  [key: string]: unknown;
}

/** Publish an event to a Redis channel (JSON-encoded). */
export async function broadcast(channel: string, event: WsEvent): Promise<void> {
  await pub.publish(channel, JSON.stringify(event));
}

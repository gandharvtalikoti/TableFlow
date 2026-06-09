import { Redis } from "ioredis";
import { config } from "../config.js";

/**
 * Redis clients.
 *
 * - `redis` — general-purpose client (GET/SET, cache, and PUBLISH).
 * - `sub`   — a dedicated duplicate connection for SUBSCRIBE. A connection in
 *             subscriber mode cannot issue normal commands, so it MUST be separate.
 *
 * `pub` is an alias of `redis` for readability at publish sites.
 */
export const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: 3,
  lazyConnect: false,
});

/** Publisher (same connection as the general client; publishing is allowed there). */
export const pub = redis;

/** Subscriber — a duplicate connection, required for SUBSCRIBE/PSUBSCRIBE. */
export const sub = redis.duplicate();

// Attach error listeners so a downed Redis logs instead of crashing the process
// (ioredis throws on an unhandled "error" event).
redis.on("error", (err) => console.error("[redis] client error:", err.message));
sub.on("error", (err) => console.error("[redis] subscriber error:", err.message));

/** Close all Redis connections (called on graceful shutdown). */
export async function closeRedis(): Promise<void> {
  await Promise.allSettled([redis.quit(), sub.quit()]);
}

import type { FastifyInstance } from "fastify";
import { healthRoutes } from "./health.js";

/**
 * Register all HTTP routes. Feature routes (restaurants, menu, sessions,
 * orders, payments…) will be added here as they are built.
 */
export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await app.register(healthRoutes);
  // await app.register(restaurantRoutes, { prefix: "/api/restaurant" });
  // await app.register(orderRoutes, { prefix: "/api/order" });
}

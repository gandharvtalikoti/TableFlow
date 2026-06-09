import type { FastifyInstance } from "fastify";
import { healthRoutes } from "./health.js";
import tableRoutes from "./tables.js";
import menuRoutes from "./menu.js";
import orderRoutes from "./orders.js";

/**
 * Register all HTTP routes. Feature routes (payments…) are added here as built.
 */
export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await app.register(healthRoutes);
  await app.register(tableRoutes);
  await app.register(menuRoutes);
  await app.register(orderRoutes);
}

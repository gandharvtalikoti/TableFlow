import type { FastifyInstance } from "fastify";
import { healthRoutes } from "./health.js";
import menuRoutes from "./menu.js";

/**
 * Register all HTTP routes. Feature routes (sessions, orders, payments…)
 * are added here as they are built.
 */
export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await app.register(healthRoutes);
  await app.register(menuRoutes);
}

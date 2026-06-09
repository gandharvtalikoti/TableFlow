import type { FastifyInstance } from "fastify";

/** Liveness/readiness probe. */
export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/health", async () => ({
    status: "ok",
    service: "tableflow-api",
    time: new Date().toISOString(),
  }));
}

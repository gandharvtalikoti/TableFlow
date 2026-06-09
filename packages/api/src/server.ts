import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { config } from "./config.js";
import { registerRoutes } from "./routes/index.js";
import { registerWebsocket } from "./websocket/index.js";

/**
 * Build and configure a Fastify instance.
 * Kept separate from `index.ts` so tests can spin up the server without listening.
 */
export async function buildServer(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.isProd
      ? true
      : { transport: { target: "pino-pretty" } },
  });

  await app.register(cors, { origin: config.clientOrigins });
  await app.register(websocket);

  await app.register(registerRoutes);
  await app.register(registerWebsocket);

  return app;
}

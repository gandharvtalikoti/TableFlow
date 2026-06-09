import Fastify, { type FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import cors from "@fastify/cors";
import sensible from "@fastify/sensible";
import jwt from "@fastify/jwt";
import websocket from "@fastify/websocket";
import { config } from "./config.js";
import authPlugin from "./plugins/auth.js";
import { registerRoutes } from "./routes/index.js";
import { registerWebsocket } from "./websocket/index.js";
import { AppError, type ErrorCode } from "./lib/errors.js";
import { closeDb } from "./lib/db.js";
import { closeRedis } from "./lib/redis.js";

/**
 * Build and configure the Fastify application.
 * Kept separate from `index.ts` so tests can build the app without listening.
 */
export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      // Structured JSON in production; pretty output in development.
      ...(config.isProd
        ? {}
        : {
            transport: {
              target: "pino-pretty",
              options: { translateTime: "HH:MM:ss Z", ignore: "pid,hostname" },
            },
          }),
    },
  });

  // IMPORTANT: register the error/not-found handlers and hooks BEFORE the route
  // plugins. Each `register()` synchronously creates the child's encapsulation
  // context, which captures the parent's *current* error handler — so handlers
  // set afterwards would not be inherited by already-registered route plugins.

  // --- Standard error envelope: { success: false, error, code } ---
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      request.log.warn({ code: error.code, err: error }, error.message);
      return reply
        .status(error.statusCode)
        .send({ success: false, error: error.message, code: error.code });
    }

    // Fastify JSON-schema validation failures
    if (error.validation) {
      request.log.warn({ err: error }, "validation error");
      const code: ErrorCode = "VALIDATION";
      return reply.status(400).send({ success: false, error: error.message, code });
    }

    // Errors carrying an HTTP status (e.g. @fastify/jwt, @fastify/sensible)
    const statusCode = typeof error.statusCode === "number" ? error.statusCode : 500;
    if (statusCode >= 500) {
      request.log.error({ err: error }, "unhandled error");
      return reply
        .status(500)
        .send({ success: false, error: "Internal Server Error", code: "INTERNAL" });
    }

    const code =
      statusCode === 401 ? "UNAUTHORIZED" : statusCode === 404 ? "NOT_FOUND" : "ERROR";
    return reply.status(statusCode).send({ success: false, error: error.message, code });
  });

  app.setNotFoundHandler((request, reply) => {
    const code: ErrorCode = "NOT_FOUND";
    reply.status(404).send({
      success: false,
      error: `Route ${request.method}:${request.url} not found`,
      code,
    });
  });

  // --- Graceful resource cleanup on app.close() ---
  app.addHook("onClose", async () => {
    await Promise.allSettled([closeDb(), closeRedis()]);
  });

  // --- Security & utility plugins ---
  await app.register(helmet);
  await app.register(sensible);
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
  });
  await app.register(jwt, { secret: config.jwtSecret });
  await app.register(authPlugin); // registers verifyToken / verifyManager / verifyAdmin

  // --- Realtime + feature routes ---
  await app.register(websocket);
  await app.register(registerRoutes);
  await app.register(registerWebsocket);

  return app;
}

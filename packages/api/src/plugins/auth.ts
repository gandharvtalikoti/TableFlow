import fp from "fastify-plugin";
import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "../config.js";
import { AppError } from "../lib/errors.js";

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

declare module "fastify" {
  interface FastifyInstance {
    /** Requires a valid JWT (any role). Use as a route `preHandler`. */
    verifyToken: Guard;
    /** Requires a valid JWT with role `manager` or `owner`. */
    verifyManager: Guard;
    /** Requires a valid `x-admin-secret` header matching ADMIN_SECRET. */
    verifyAdmin: Guard;
  }
}

/**
 * Registers authentication guard decorators.
 * Requires `@fastify/jwt` to be registered first (done in `app.ts`).
 */
export default fp(
  async (fastify) => {
    const verifyToken: Guard = async (request) => {
      try {
        await request.jwtVerify();
      } catch {
        throw AppError.unauthorized("Invalid or missing authentication token");
      }
    };

    const verifyManager: Guard = async (request, reply) => {
      await verifyToken(request, reply);
      const role = request.user.role;
      if (role !== "manager" && role !== "owner") {
        throw AppError.unauthorized("Manager or owner role required");
      }
    };

    const verifyAdmin: Guard = async (request) => {
      const header = request.headers["x-admin-secret"];
      const provided = Array.isArray(header) ? header[0] : header;
      if (!provided || provided !== config.adminSecret) {
        throw AppError.unauthorized("Invalid or missing admin secret");
      }
    };

    fastify.decorate("verifyToken", verifyToken);
    fastify.decorate("verifyManager", verifyManager);
    fastify.decorate("verifyAdmin", verifyAdmin);
  },
  { name: "auth" },
);

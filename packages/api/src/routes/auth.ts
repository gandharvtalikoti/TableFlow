import type { FastifyPluginAsync, FastifySchema } from "fastify";
import bcrypt from "bcryptjs";
import { query, queryOne } from "../lib/db.js";
import { AppError } from "../lib/errors.js";
import { ok, type JwtUser } from "../types/index.js";

/** Manager JWT payload (signed shape; cast through JwtUser for @fastify/jwt). */
interface ManagerToken {
  managerId: string;
  sub: string;
  tenantId: string;
  outletIds: string[];
  role: "owner" | "manager" | "staff";
}

function signManager(app: Parameters<FastifyPluginAsync>[0], m: Omit<ManagerToken, "sub">): string {
  const payload: ManagerToken = { ...m, sub: m.managerId };
  return app.jwt.sign(payload as unknown as JwtUser, { expiresIn: "24h" });
}

const loginSchema: FastifySchema = {
  body: {
    type: "object",
    additionalProperties: false,
    required: ["email", "password"],
    properties: {
      email: { type: "string", minLength: 3, maxLength: 255 },
      password: { type: "string", minLength: 1, maxLength: 200 },
    },
  },
};

const authRoutes: FastifyPluginAsync = async (app) => {
  // POST /api/auth/manager/login
  app.post<{ Body: { email: string; password: string } }>(
    "/api/auth/manager/login",
    { schema: loginSchema },
    async (request) => {
      const { email, password } = request.body;

      const manager = await queryOne<{
        id: string;
        tenant_id: string;
        name: string;
        password_hash: string;
        role: "owner" | "manager" | "staff";
        outlet_ids: string[] | null;
      }>(
        `SELECT id, tenant_id, name, password_hash, role, outlet_ids
           FROM managers WHERE lower(email) = lower($1)`,
        [email],
      );
      // Same error whether the email is unknown or the password is wrong.
      if (!manager || !(await bcrypt.compare(password, manager.password_hash))) {
        throw AppError.unauthorized("Invalid email or password");
      }

      const outletIds = manager.outlet_ids ?? [];
      const token = signManager(app, {
        managerId: manager.id,
        tenantId: manager.tenant_id,
        outletIds,
        role: manager.role,
      });

      const outlets = outletIds.length
        ? await query<{ id: string; name: string }>(
            `SELECT id, name FROM outlets WHERE id = ANY($1::uuid[]) ORDER BY name`,
            [outletIds],
          )
        : [];

      return ok({ token, manager: { name: manager.name, role: manager.role, outlets } });
    },
  );

  // POST /api/auth/manager/refresh — re-issue a 24h token for a valid manager.
  app.post("/api/auth/manager/refresh", { preHandler: app.verifyManager }, async (request) => {
    const u = request.user as unknown as ManagerToken;
    const token = signManager(app, {
      managerId: u.managerId ?? u.sub,
      tenantId: u.tenantId,
      outletIds: u.outletIds ?? [],
      role: u.role,
    });
    return ok({ token });
  });

  // POST /api/auth/manager/logout — stateless; the cookie is cleared by the web app.
  app.post("/api/auth/manager/logout", async () => ok({ loggedOut: true }));
};

export default authRoutes;

import type { FastifyPluginAsync } from "fastify";
import { queryOne } from "../lib/db.js";
import { AppError } from "../lib/errors.js";
import { ok } from "../types/index.js";

/**
 * Public table resolution for the customer check-in screen.
 * GET /api/tables/resolve?token=<qrToken>
 *  - 404 if the token is unknown or the table is inactive ("not a valid QR")
 *  - 200 with outlet/restaurant info + `occupied` flag otherwise
 */
const tableRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Querystring: { token: string } }>(
    "/api/tables/resolve",
    {
      schema: {
        querystring: {
          type: "object",
          required: ["token"],
          properties: { token: { type: "string", minLength: 1, maxLength: 12 } },
        },
      },
    },
    async (request) => {
      const { token } = request.query;

      const row = await queryOne<{
        table_id: string;
        table_number: string;
        is_active: boolean;
        outlet_id: string;
        outlet_name: string;
        restaurant_name: string;
        restaurant_slug: string;
        logo_url: string | null;
      }>(
        `SELECT t.id AS table_id, t.table_number, t.is_active,
                o.id AS outlet_id, o.name AS outlet_name,
                tn.name AS restaurant_name, tn.slug AS restaurant_slug, tn.logo_url
           FROM tables t
           JOIN outlets o ON o.id = t.outlet_id
           JOIN tenants tn ON tn.id = o.tenant_id
          WHERE t.token = $1`,
        [token],
      );
      if (!row || !row.is_active) {
        throw AppError.notFound("This QR code is not valid");
      }

      const occ = await queryOne<{ occupied: boolean }>(
        `SELECT EXISTS(
           SELECT 1 FROM sessions
            WHERE table_id = $1 AND status NOT IN ('paid','closed')
         ) AS occupied`,
        [row.table_id],
      );

      return ok({
        table: { id: row.table_id, tableNumber: row.table_number },
        outlet: { id: row.outlet_id, name: row.outlet_name },
        restaurant: {
          name: row.restaurant_name,
          slug: row.restaurant_slug,
          logoUrl: row.logo_url,
        },
        occupied: Boolean(occ?.occupied),
      });
    },
  );
};

export default tableRoutes;

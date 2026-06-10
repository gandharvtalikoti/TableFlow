/**
 * QR token resolution.
 * Requires Postgres + Redis (see test_ordering_flow.test.ts header).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { createFixture, destroyFixture, type Fixture } from "./helpers.js";

let app: FastifyInstance;
let fx: Fixture;

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
  fx = await createFixture(app);
});

afterAll(async () => {
  if (fx) await destroyFixture(fx.tenantId);
  if (app) await app.close();
});

describe("table token resolution", () => {
  it("resolves a valid token to a free table", async () => {
    const res = await request(app.server).get(`/api/tables/resolve?token=${fx.token}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.table.tableNumber).toBe("1");
    expect(res.body.data.occupied).toBe(false);
  });

  it("reports occupied after a session starts on the table", async () => {
    await request(app.server)
      .post("/api/sessions/start")
      .send({ tableToken: fx.token, name: "Guest", phone: "9876500000", email: "g@test.dev", partySize: 1 })
      .expect(201);

    const res = await request(app.server).get(`/api/tables/resolve?token=${fx.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.occupied).toBe(true);
  });

  it("rejects an unknown token with 404", async () => {
    const res = await request(app.server).get(`/api/tables/resolve?token=nope12`);
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe("NOT_FOUND");
  });

  // Token rotation (rotateTableToken + table_token_history) is part of the
  // not-yet-built qrService task; enable this once that lands.
  it.skip("rotates a table token and invalidates the old one", () => {
    // POST /api/admin/.../rotate -> new token; old token valid_until = now()+10m; needs_reprint = true
  });
});

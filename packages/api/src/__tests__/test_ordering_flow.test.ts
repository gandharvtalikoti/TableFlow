/**
 * Full ordering happy path.
 * Requires a running Postgres (with migrations applied) + Redis:
 *   make up && make db-migrate   (then)  pnpm --filter @tableflow/api test
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { query } from "../lib/db.js";
import { redis } from "../lib/redis.js";
import { createFixture, destroyFixture, collectChannel, wait, type Fixture } from "./helpers.js";

let app: FastifyInstance;
let fx: Fixture;

// State shared across the ordered steps.
let sessionToken = "";
let sessionId = "";
let orderId = "";

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
  fx = await createFixture(app);
});

afterAll(async () => {
  if (fx) await destroyFixture(fx.tenantId);
  if (app) await app.close();
});

describe("ordering flow (happy path)", () => {
  it("b) starts a session and returns a session token", async () => {
    const res = await request(app.server)
      .post("/api/sessions/start")
      .send({ tableToken: fx.token, name: "Asha", phone: "9876543210", email: "asha@test.dev", partySize: 2 });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.sessionToken).toBeTruthy();
    expect(res.body.data.tableNumber).toBe("1");
    sessionToken = res.body.data.sessionToken;
    sessionId = res.body.data.sessionId;
  });

  it("c) returns the menu grouped by category", async () => {
    const res = await request(app.server).get(`/api/outlets/${fx.outletId}/menu`);
    expect(res.status).toBe(200);
    const categories = res.body.data.categories as Array<{ name: string; items: Array<{ id: string; name: string }> }>;
    expect(categories).toHaveLength(1);
    expect(categories[0]!.name).toBe("Mains");
    const names = categories[0]!.items.map((i) => i.name).sort();
    expect(names).toEqual(["Chicken 65", "Paneer Tikka"]);
  });

  it("d) places an order and publishes NEW_ORDER over the outlet channel", async () => {
    const channel = await collectChannel(`outlet:${fx.outletId}`);
    const res = await request(app.server)
      .post(`/api/sessions/${sessionId}/orders`)
      .set("Authorization", `Bearer ${sessionToken}`)
      .send({ items: [{ menuItemId: fx.item1Id, quantity: 2, notes: "less spicy" }, { menuItemId: fx.item2Id, quantity: 1 }] });

    expect(res.status).toBe(201);
    expect(res.body.data.orderId).toBeTruthy();
    expect(res.body.data.status).toBe("pending");
    orderId = res.body.data.orderId;

    // Order persisted with its line items.
    const items = await query(`SELECT * FROM order_items WHERE order_id = $1`, [orderId]);
    expect(items).toHaveLength(2);

    await wait(300);
    await channel.stop();
    expect(channel.messages.some((m) => m.type === "NEW_ORDER")).toBe(true);
  });

  it("e) advances the order through every status", async () => {
    for (const status of ["accepted", "preparing", "ready", "delivered"] as const) {
      const res = await request(app.server)
        .patch(`/api/orders/${orderId}/status`)
        .set("Authorization", `Bearer ${fx.managerToken}`)
        .send({ status });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe(status);
    }
  });

  it("f) accepts a bill request", async () => {
    const res = await request(app.server)
      .post(`/api/sessions/${sessionId}/request-bill`)
      .set("Authorization", `Bearer ${sessionToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("bill_requested");
  });

  it("g) marks paid: writes a receipt and queues the email job", async () => {
    const queueBefore = await redis.llen("receipts:queue");

    const res = await request(app.server)
      .post(`/api/sessions/${sessionId}/mark-paid`)
      .set("Authorization", `Bearer ${fx.managerToken}`)
      .send({ paymentMethod: "cash" });

    expect(res.status).toBe(200);
    // subtotal = 2*280 + 1*320 = 880; gst 5% = 44; total = 924
    expect(res.body.data.receipt.subtotal).toBe(880);
    expect(res.body.data.receipt.total).toBe(924);

    const receipts = await query(`SELECT * FROM receipts WHERE session_id = $1`, [sessionId]);
    expect(receipts).toHaveLength(1);

    const queueAfter = await redis.llen("receipts:queue");
    expect(queueAfter).toBe(queueBefore + 1);
  });
});

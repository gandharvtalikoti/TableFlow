/**
 * Availability toggle: invalidates the menu cache and publishes AVAILABILITY_CHANGE.
 * Requires Postgres + Redis (see test_ordering_flow.test.ts header).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app.js";
import { redis } from "../lib/redis.js";
import { createFixture, destroyFixture, collectChannel, wait, type Fixture } from "./helpers.js";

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

describe("menu availability", () => {
  it("caches the public menu, then invalidates it and emits AVAILABILITY_CHANGE on toggle", async () => {
    const cacheKey = `menu:${fx.outletId}`;
    await redis.del(cacheKey);

    // Priming GET populates the 30s cache.
    await request(app.server).get(`/api/outlets/${fx.outletId}/menu`).expect(200);
    expect(await redis.get(cacheKey)).not.toBeNull();

    const channel = await collectChannel(`outlet:${fx.outletId}`);
    const res = await request(app.server)
      .patch(`/api/outlets/${fx.outletId}/menu/items/${fx.item1Id}/availability`)
      .set("Authorization", `Bearer ${fx.managerToken}`)
      .send({ availability: "out_of_stock" });

    expect(res.status).toBe(200);
    expect(res.body.data.item.availability).toBe("out_of_stock");

    // Cache invalidated.
    expect(await redis.get(cacheKey)).toBeNull();

    // Realtime event published.
    await wait(300);
    await channel.stop();
    const event = channel.messages.find((m) => m.type === "AVAILABILITY_CHANGE");
    expect(event).toBeTruthy();
    expect(event?.itemId).toBe(fx.item1Id);
    expect(event?.availability).toBe("out_of_stock");
  });
});

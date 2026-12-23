import request from "supertest";
import { describe, expect, it, vi } from "vitest";

// The limiter is skipped in tests, so this file runs the app as in development.
vi.mock("../config/env.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../config/env.js")>();
  return { env: { ...actual.env, NODE_ENV: "development", TRUST_PROXY: 1 } };
});

const { app } = await import("../app.js");
const { env } = await import("../config/env.js");

// The requests have no login, so they get 401: the limiter runs before
// requireAuth, so they still count.
describe("write limiter", () => {
  it("allows 20 order and booking requests, then returns 429", async () => {
    for (let i = 0; i < 10; i++) {
      const order = await request(app).post("/api/orders").send({});
      expect(order.status).toBe(401);
      const booking = await request(app).post("/api/bookings").send({});
      expect(booking.status).toBe(401);
    }

    const res = await request(app).post("/api/orders").send({});

    expect(res.status).toBe(429);
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(14 * 60);
    expect(res.body).toEqual({
      error: { message: "Too many requests, please try again later" },
    });
  });

  it("does not limit GET requests", async () => {
    const res = await request(app).get("/api/products");

    expect(res.status).toBe(200);
  });

  it("counts each client behind the proxy separately", async () => {
    const send = (forwardedFor: string) =>
      request(app)
        .post("/api/orders")
        .set("X-Forwarded-For", forwardedFor)
        .send({});
    for (let i = 0; i < 20; i++) await send("1.1.1.1");

    const fakeFirstEntry = await send("8.8.8.8, 1.1.1.1");
    const otherClient = await send("2.2.2.2");

    expect(fakeFirstEntry.status).toBe(429);
    expect(otherClient.status).toBe(401);
  });

  it("counts each visitor behind the website proxy separately", async () => {
    const send = (visitorIp: string) =>
      request(app)
        .post("/api/orders")
        .set({ "X-Proxy-Secret": env.PROXY_SECRET, "X-Visitor-IP": visitorIp })
        .send({});
    for (let i = 0; i < 20; i++) await send("203.0.113.7");

    expect((await send("203.0.113.7")).status).toBe(429);
    expect((await send("198.51.100.1")).status).toBe(401);
  });
});

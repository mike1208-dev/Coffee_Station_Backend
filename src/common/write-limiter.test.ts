import request from "supertest";
import { describe, expect, it, vi } from "vitest";

// The limiter is skipped in tests, so this file runs the app as in development.
vi.mock("../config/env.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../config/env.js")>();
  return { env: { ...actual.env, NODE_ENV: "development" } };
});

const { app } = await import("../app.js");

describe("write limiter", () => {
  it("allows 20 order and booking requests, then returns 429", async () => {
    for (let i = 0; i < 10; i++) {
      const order = await request(app).post("/api/orders").send({});
      expect(order.status).toBe(400);
      const booking = await request(app).post("/api/bookings").send({});
      expect(booking.status).toBe(400);
    }

    const res = await request(app).post("/api/orders").send({});

    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
    expect(res.body).toEqual({
      error: { message: "Too many requests, please try again later" },
    });
  });

  it("does not limit GET requests", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
  });
});

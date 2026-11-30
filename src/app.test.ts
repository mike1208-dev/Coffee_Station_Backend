import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "./app.js";
import { env } from "./config/env.js";

describe("CORS", () => {
  it("allows the frontend origin", async () => {
    const res = await request(app)
      .get("/health")
      .set("Origin", env.CORS_ORIGIN);

    expect(res.headers["access-control-allow-origin"]).toBe(env.CORS_ORIGIN);
  });

  it("sends no CORS header to another origin", async () => {
    const res = await request(app)
      .get("/health")
      .set("Origin", "http://evil.example");

    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("answers the preflight for the frontend origin", async () => {
    const res = await request(app)
      .options("/api/orders")
      .set("Origin", env.CORS_ORIGIN)
      .set("Access-Control-Request-Method", "POST");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe(env.CORS_ORIGIN);
    expect(res.headers["access-control-allow-methods"]).toContain("POST");
  });
});

describe("request handling", () => {
  it("returns 400, not 415, for a POST with no body", async () => {
    const res = await request(app).post("/api/orders");

    expect(res.status).toBe(400);
  });

  it("returns 415 for a body that is not JSON", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Origin", env.CORS_ORIGIN)
      .set("Content-Type", "text/plain")
      .send("hello");

    expect(res.status).toBe(415);
    expect(res.headers["access-control-allow-origin"]).toBe(env.CORS_ORIGIN);
    expect(res.body).toEqual({
      error: { message: "Unsupported content type" },
    });
  });

  it("does not send X-Powered-By", async () => {
    const res = await request(app).get("/health");

    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

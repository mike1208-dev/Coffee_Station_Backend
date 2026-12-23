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
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("allows cookies only for the frontend origin", async () => {
    const ours = await request(app)
      .get("/health")
      .set("Origin", env.CORS_ORIGIN);
    const other = await request(app)
      .get("/health")
      .set("Origin", "http://evil.example");

    expect(ours.headers["access-control-allow-origin"]).toBe(env.CORS_ORIGIN);
    expect(ours.headers["access-control-allow-credentials"]).toBe("true");
    // The cors library sends Allow-Credentials to everyone, but without
    // Allow-Origin the browser does not let another site read the answer.
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("Origin check", () => {
  const FORBIDDEN = {
    error: { message: "Request from another site is not allowed" },
  };

  it.each([
    ["post", "/api/auth/login"],
    ["post", "/api/auth/logout"],
    ["post", "/api/auth/refresh-token"],
    ["post", "/api/orders"],
    ["post", "/api/bookings"],
    ["put", "/api/orders"],
    ["patch", "/api/orders"],
    ["delete", "/api/orders"],
  ] as const)("gives 403 for %s %s from another site", async (method, path) => {
    const agent = request(app);
    const res = await agent[method](path)
      .set("Origin", "http://evil.example")
      .send({});

    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
  });

  it("gives 403 for Origin null (a sandboxed page or a file)", async () => {
    const res = await request(app)
      .post("/api/auth/logout")
      .set("Origin", "null");
    expect(res.status).toBe(403);
  });

  it("lets the frontend origin and requests without Origin through", async () => {
    const ours = await request(app)
      .post("/api/auth/logout")
      .set("Origin", env.CORS_ORIGIN);
    const noOrigin = await request(app).post("/api/auth/logout");

    expect(ours.status).toBe(204);
    expect(noOrigin.status).toBe(204);
  });

  it("never blocks GET", async () => {
    const res = await request(app)
      .get("/api/products")
      .set("Origin", "http://evil.example");
    expect(res.status).toBe(200);
  });

  it("checks the origin before the JSON-only rule", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Origin", "http://evil.example")
      .set("Content-Type", "text/plain")
      .send("hello");
    expect(res.status).toBe(403);
  });
});

describe("request handling", () => {
  it("returns 400, not 415, for a POST with no body", async () => {
    const res = await request(app).post("/api/auth/login");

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

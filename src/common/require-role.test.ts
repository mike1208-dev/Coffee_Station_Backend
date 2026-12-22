import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { Role } from "../generated/prisma/enums.js";
import type { AuthUser } from "../modules/auth/tokens.js";
import { errorHandler } from "./error-handler.js";
import { requireRole } from "./require-role.js";

// A tiny app: the test sets req.user itself, as requireAuth would.
const appWith = (user?: AuthUser) => {
  const testApp = express();
  testApp.get(
    "/admin-only",
    (req, _res, next) => {
      req.user = user;
      next();
    },
    requireRole(Role.Admin),
    (_req, res) => {
      res.json({ ok: true });
    },
  );
  testApp.use(errorHandler);
  return testApp;
};

const NOT_ALLOWED = { error: { message: "You are not allowed to do this" } };

describe("requireRole", () => {
  it("lets a user with that role through", async () => {
    const res = await request(appWith({ id: "1", role: Role.Admin })).get(
      "/admin-only",
    );
    expect(res.status).toBe(200);
  });

  it("gives 403 for a user with another role", async () => {
    const res = await request(appWith({ id: "1", role: Role.Customer })).get(
      "/admin-only",
    );
    expect(res.status).toBe(403);
    expect(res.body).toEqual(NOT_ALLOWED);
  });

  it("gives 403 when there is no user at all", async () => {
    const res = await request(appWith()).get("/admin-only");
    expect(res.status).toBe(403);
    expect(res.body).toEqual(NOT_ALLOWED);
  });
});

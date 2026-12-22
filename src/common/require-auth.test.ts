import cookieParser from "cookie-parser";
import express from "express";
import { SignJWT } from "jose";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { env } from "../config/env.js";
import { Role } from "../generated/prisma/enums.js";
import { createAccessToken } from "../modules/auth/tokens.js";
import { errorHandler } from "./error-handler.js";
import { requireAuth } from "./require-auth.js";

// A tiny app with one protected route, because no real route uses requireAuth yet.
const testApp = express();
testApp.use(cookieParser());
testApp.get("/protected", requireAuth, (req, res) => {
  res.json({ user: req.user });
});
testApp.use(errorHandler);

const user = { id: "user-1", role: Role.Admin };
const getWith = (cookie?: string) => {
  const req = request(testApp).get("/protected");
  return cookie ? req.set("Cookie", cookie) : req;
};
const PLEASE_LOG_IN = { error: { message: "Please log in" } };

describe("requireAuth", () => {
  it("lets a valid access token through and sets req.user", async () => {
    const token = await createAccessToken(user);
    const res = await getWith(`access_token=${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user });
  });

  it("gives 401 without a token", async () => {
    const res = await getWith();
    expect(res.status).toBe(401);
    expect(res.body).toEqual(PLEASE_LOG_IN);
  });

  it("gives 401 for an expired token", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ role: user.role })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt(now - 3600)
      .setExpirationTime(now - 60)
      .sign(new TextEncoder().encode(env.JWT_SECRET));

    const res = await getWith(`access_token=${token}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual(PLEASE_LOG_IN);
  });

  it("gives 401 for a changed token or a token in another cookie", async () => {
    const token = await createAccessToken(user);
    const changed = `${token.slice(0, -2)}xx`;

    expect((await getWith(`access_token=${changed}`)).status).toBe(401);
    expect((await getWith("access_token=")).status).toBe(401);
    expect((await getWith(`refresh_token=${token}`)).status).toBe(401);
  });
});

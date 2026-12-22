import { decodeJwt, SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { env } from "../../config/env.js";
import { Role } from "../../generated/prisma/enums.js";
import {
  ACCESS_TOKEN_MINUTES,
  createAccessToken,
  createRefreshToken,
  hashToken,
  verifyAccessToken,
} from "./tokens.js";

const user = { id: "user-1", role: Role.Admin };
const secretKey = new TextEncoder().encode(env.JWT_SECRET);
const nowInSeconds = () => Math.floor(Date.now() / 1000);

describe("access token", () => {
  it("gives back the same user", async () => {
    const token = await createAccessToken(user);
    expect(await verifyAccessToken(token)).toEqual(user);
  });

  it("holds only sub, role, iat and exp, and lasts 15 minutes", async () => {
    const payload = decodeJwt(await createAccessToken(user));
    expect(Object.keys(payload).sort()).toEqual(["exp", "iat", "role", "sub"]);
    expect(payload.exp! - payload.iat!).toBe(ACCESS_TOKEN_MINUTES * 60);
  });

  it("rejects a changed token", async () => {
    const token = await createAccessToken(user);
    const [header, , signature] = token.split(".");
    const otherBody = Buffer.from(
      JSON.stringify({ ...decodeJwt(token), role: "Owner" }),
    ).toString("base64url");
    expect(
      await verifyAccessToken(`${header}.${otherBody}.${signature}`),
    ).toBeNull();
  });

  it("rejects an expired token", async () => {
    const token = await new SignJWT({ role: user.role })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt(nowInSeconds() - 3600)
      .setExpirationTime(nowInSeconds() - 60)
      .sign(secretKey);
    expect(await verifyAccessToken(token)).toBeNull();
  });

  it("rejects another algorithm, another secret and no signature", async () => {
    const sign = (alg: string, key: Uint8Array) =>
      new SignJWT({ role: user.role })
        .setProtectedHeader({ alg })
        .setSubject(user.id)
        .setExpirationTime("15m")
        .sign(key);
    const unsigned = [
      Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url"),
      Buffer.from(JSON.stringify({ sub: user.id, role: user.role })).toString(
        "base64url",
      ),
      "",
    ].join(".");

    expect(await verifyAccessToken(await sign("HS512", secretKey))).toBeNull();
    expect(
      await verifyAccessToken(
        await sign("HS256", new TextEncoder().encode("x".repeat(32))),
      ),
    ).toBeNull();
    expect(await verifyAccessToken(unsigned)).toBeNull();
    expect(await verifyAccessToken("not-a-token")).toBeNull();
  });

  it("rejects a token without a known role", async () => {
    const token = await new SignJWT({ role: "Owner" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setExpirationTime("15m")
      .sign(secretKey);
    expect(await verifyAccessToken(token)).toBeNull();
  });
});

describe("refresh token", () => {
  it("is long and never the same twice", () => {
    const tokens = new Set(Array.from({ length: 100 }, createRefreshToken));
    expect(tokens.size).toBe(100);
    for (const token of tokens) expect(token).toMatch(/^[\w-]{43}$/);
  });

  it("has a hash that is the same each time and is not the token", () => {
    const token = createRefreshToken();
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
    expect(hashToken(createRefreshToken())).not.toBe(hashToken(token));
  });
});

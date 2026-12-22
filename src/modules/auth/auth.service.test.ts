import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../config/prisma.js";
import { Role } from "../../generated/prisma/enums.js";
import { hashPassword } from "../users/password.js";
import {
  login,
  logout,
  refresh,
  SESSION_ENDED_MESSAGE,
  WRONG_LOGIN_MESSAGE,
} from "./auth.service.js";
import { hashToken, verifyAccessToken } from "./tokens.js";

const PASSWORD = "secret pass";
let userId: string;

beforeEach(async () => {
  await prisma.user.deleteMany();
  const user = await prisma.user.create({
    data: {
      username: "nick",
      phone: "555-1234",
      passwordHash: await hashPassword(PASSWORD),
      role: Role.Admin,
    },
  });
  userId = user.id;
});

afterEach(async () => {
  await prisma.user.deleteMany();
});

const savedTokens = () => prisma.refreshToken.findMany({ where: { userId } });

describe("login", () => {
  it("gives the user and a working pair of tokens", async () => {
    const session = await login("nick", PASSWORD);

    expect(session.user).toEqual({
      id: userId,
      username: "nick",
      role: Role.Admin,
    });
    expect(await verifyAccessToken(session.accessToken)).toEqual({
      id: userId,
      role: Role.Admin,
    });
    const [saved] = await savedTokens();
    expect(saved?.tokenHash).toBe(hashToken(session.refreshToken));
    expect(saved?.tokenHash).not.toBe(session.refreshToken);
  });

  it("gives the same 401 for a wrong password and an unknown username", async () => {
    const wrong = { statusCode: 401, message: WRONG_LOGIN_MESSAGE };
    await expect(login("nick", "wrong pass")).rejects.toMatchObject(wrong);
    await expect(login("nobody", PASSWORD)).rejects.toMatchObject(wrong);
    expect(await savedTokens()).toHaveLength(0);
  });

  it("deletes the user's expired tokens", async () => {
    await prisma.refreshToken.create({
      data: { userId, tokenHash: "old", expiresAt: new Date(Date.now() - 1) },
    });
    await login("nick", PASSWORD);

    const hashes = (await savedTokens()).map((t) => t.tokenHash);
    expect(hashes).toHaveLength(1);
    expect(hashes).not.toContain("old");
  });
});

describe("refresh", () => {
  it("gives a new pair, and the old refresh token stops working", async () => {
    const first = await login("nick", PASSWORD);
    const second = await refresh(first.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(await verifyAccessToken(second.accessToken)).toEqual({
      id: userId,
      role: Role.Admin,
    });
    await expect(refresh(first.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
      message: SESSION_ENDED_MESSAGE,
    });
  });

  it("ends all of the user's tokens when an old one is used again", async () => {
    const first = await login("nick", PASSWORD);
    const otherDevice = await login("nick", PASSWORD);
    const second = await refresh(first.refreshToken);

    await expect(refresh(first.refreshToken)).rejects.toThrow();
    expect(await savedTokens()).toHaveLength(0);
    await expect(refresh(second.refreshToken)).rejects.toThrow();
    await expect(refresh(otherDevice.refreshToken)).rejects.toThrow();
  });

  it("lets only one of two refreshes at the same moment succeed", async () => {
    const { refreshToken } = await login("nick", PASSWORD);
    const results = await Promise.allSettled([
      refresh(refreshToken),
      refresh(refreshToken),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("deletes the user's expired tokens", async () => {
    const { refreshToken } = await login("nick", PASSWORD);
    await prisma.refreshToken.create({
      data: { userId, tokenHash: "old", expiresAt: new Date(Date.now() - 1) },
    });
    await refresh(refreshToken);

    const hashes = (await savedTokens()).map((t) => t.tokenHash);
    expect(hashes).toHaveLength(2);
    expect(hashes).not.toContain("old");
  });

  it("rejects an unknown or expired token", async () => {
    await expect(refresh("unknown")).rejects.toMatchObject({ statusCode: 401 });

    await prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken("expired"),
        expiresAt: new Date(Date.now() - 1),
      },
    });
    await expect(refresh("expired")).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe("logout", () => {
  it("ends only that session", async () => {
    const one = await login("nick", PASSWORD);
    const two = await login("nick", PASSWORD);
    await logout(one.refreshToken);

    await expect(refresh(one.refreshToken)).rejects.toThrow();
    await expect(refresh(two.refreshToken)).resolves.toBeDefined();
  });

  it("does nothing for an unknown token", async () => {
    await expect(logout("unknown")).resolves.toBeUndefined();
  });
});

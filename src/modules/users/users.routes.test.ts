import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { app } from "../../app.js";
import { prisma } from "../../config/prisma.js";
import { Role } from "../../generated/prisma/enums.js";
import { loginLimitStore } from "../auth/login-limiter.js";
import { hashPassword, verifyPassword } from "./password.js";
import { passwordChangeLimitStore } from "./password-change-limiter.js";

const PASSWORD = "secret pass";
let customerId: string;

beforeEach(async () => {
  loginLimitStore.resetAll();
  passwordChangeLimitStore.resetAll();
  await prisma.user.deleteMany();
  const passwordHash = await hashPassword(PASSWORD);
  const customer = await prisma.user.create({
    data: {
      username: "anna",
      phone: "555-1111",
      passwordHash,
      role: Role.Customer,
    },
  });
  customerId = customer.id;
  await prisma.user.create({
    data: {
      username: "nick",
      phone: "555-2222",
      passwordHash,
      role: Role.Admin,
    },
  });
});

afterEach(async () => {
  await prisma.user.deleteMany();
});

// Logs in through the API and gives both cookies as one Cookie header.
const loginAs = async (username: string) => {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ username, password: PASSWORD });
  expect(res.status).toBe(200);
  const setCookies = res.headers["set-cookie"] as unknown as string[];
  const pairs = setCookies.map((header) => header.split(";")[0]);
  return {
    cookie: pairs.join("; "),
    refreshCookie: pairs.find((pair) => pair?.startsWith("refresh_token="))!,
  };
};

const expectCleared = (res: request.Response) => {
  const cleared = (res.headers["set-cookie"] as unknown as string[]) ?? [];
  for (const name of ["access_token", "refresh_token"]) {
    expect(cleared.find((h) => h.startsWith(`${name}=;`))).toMatch(
      /Expires=Thu, 01 Jan 1970/,
    );
  }
};

describe("/api/users/me without login", () => {
  it.each([
    ["GET", () => request(app).get("/api/users/me")],
    ["PATCH", () => request(app).patch("/api/users/me").send({ phone: "1" })],
    [
      "DELETE",
      () => request(app).delete("/api/users/me").send({ password: PASSWORD }),
    ],
  ])("%s gives 401", async (_method, send) => {
    const res = await send();
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { message: "Please log in" } });
  });
});

describe("GET /api/users/me", () => {
  it("gives the user without the password hash", async () => {
    const { cookie } = await loginAs("anna");
    const res = await request(app).get("/api/users/me").set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        id: customerId,
        username: "anna",
        phone: "555-1111",
        role: Role.Customer,
      },
    });
  });

  it("gives 401 when the account no longer exists", async () => {
    const { cookie } = await loginAs("anna");
    await prisma.user.delete({ where: { id: customerId } });

    const res = await request(app).get("/api/users/me").set("Cookie", cookie);
    expect(res.status).toBe(401);
  });
});

describe("PATCH /api/users/me", () => {
  it("changes only the phone", async () => {
    const { cookie } = await loginAs("anna");
    const res = await request(app)
      .patch("/api/users/me")
      .set("Cookie", cookie)
      .send({ phone: " 555-9999 " });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        id: customerId,
        username: "anna",
        phone: "555-9999",
        role: Role.Customer,
      },
    });
    const saved = await prisma.user.findUniqueOrThrow({
      where: { id: customerId },
    });
    expect(saved).toMatchObject({
      username: "anna",
      phone: "555-9999",
      role: Role.Customer,
    });
  });

  it.each([
    ["a username", { phone: "555-9999", username: "other" }],
    ["a role", { phone: "555-9999", role: Role.Admin }],
    ["a password", { phone: "555-9999", password: "new pass" }],
    ["no phone", {}],
    ["an empty phone", { phone: "  " }],
    ["a phone over 30 characters", { phone: "1".repeat(31) }],
  ])("gives 400 for %s and changes nothing", async (_name, body) => {
    const { cookie } = await loginAs("anna");
    const res = await request(app)
      .patch("/api/users/me")
      .set("Cookie", cookie)
      .send(body);

    expect(res.status).toBe(400);
    const saved = await prisma.user.findUniqueOrThrow({
      where: { id: customerId },
    });
    expect(saved).toMatchObject({
      username: "anna",
      phone: "555-1111",
      role: Role.Customer,
    });
  });

  it("gives 415 for a body that is not JSON", async () => {
    const { cookie } = await loginAs("anna");
    const res = await request(app)
      .patch("/api/users/me")
      .set("Cookie", cookie)
      .set("Content-Type", "text/plain")
      .send("phone=555");
    expect(res.status).toBe(415);
  });

  it("gives 401 when the account no longer exists", async () => {
    const { cookie } = await loginAs("anna");
    await prisma.user.delete({ where: { id: customerId } });

    const res = await request(app)
      .patch("/api/users/me")
      .set("Cookie", cookie)
      .send({ phone: "555-9999" });
    expect(res.status).toBe(401);
  });
});

describe("DELETE /api/users/me", () => {
  it("deletes the account, its sessions and logs out", async () => {
    const { cookie, refreshCookie } = await loginAs("anna");
    const res = await request(app)
      .delete("/api/users/me")
      .set("Cookie", cookie)
      .send({ password: PASSWORD });

    expect(res.status).toBe(204);
    expectCleared(res);
    expect(
      await prisma.user.findUnique({ where: { id: customerId } }),
    ).toBeNull();
    expect(
      await prisma.refreshToken.count({ where: { userId: customerId } }),
    ).toBe(0);
    // Only the caller is deleted.
    expect(
      await prisma.user.findUnique({ where: { username: "nick" } }),
    ).not.toBeNull();

    const refresh = await request(app)
      .post("/api/auth/refresh-token")
      .set("Cookie", refreshCookie);
    expect(refresh.status).toBe(401);
  });

  it("gives 400 for a wrong password and keeps the account", async () => {
    const { cookie } = await loginAs("anna");
    const res = await request(app)
      .delete("/api/users/me")
      .set("Cookie", cookie)
      .send({ password: "wrong pass" });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { message: "Password is wrong" } });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(
      await prisma.user.findUnique({ where: { id: customerId } }),
    ).not.toBeNull();
  });

  it.each([
    ["no password", {}],
    ["an extra field", { password: PASSWORD, confirm: true }],
  ])("gives 400 for %s and keeps the account", async (_name, body) => {
    const { cookie } = await loginAs("anna");
    const res = await request(app)
      .delete("/api/users/me")
      .set("Cookie", cookie)
      .send(body);

    expect(res.status).toBe(400);
    expect(
      await prisma.user.findUnique({ where: { id: customerId } }),
    ).not.toBeNull();
  });

  it("gives 409 for the admin and keeps the account", async () => {
    const { cookie } = await loginAs("nick");
    const res = await request(app)
      .delete("/api/users/me")
      .set("Cookie", cookie)
      .send({ password: PASSWORD });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { message: "The admin account cannot be deleted" },
    });
    expect(await prisma.user.count({ where: { role: Role.Admin } })).toBe(1);
  });

  it("gives 415 for a body that is not JSON", async () => {
    const { cookie } = await loginAs("anna");
    const res = await request(app)
      .delete("/api/users/me")
      .set("Cookie", cookie)
      .set("Content-Type", "text/plain")
      .send("password");

    expect(res.status).toBe(415);
    expect(
      await prisma.user.findUnique({ where: { id: customerId } }),
    ).not.toBeNull();
  });

  it("gives 429 after 5 wrong passwords and keeps the account", async () => {
    const { cookie } = await loginAs("anna");
    const deleteMe = (password: string) =>
      request(app)
        .delete("/api/users/me")
        .set("Cookie", cookie)
        .send({ password });
    for (let i = 0; i < 5; i++) {
      expect((await deleteMe("wrong pass")).status).toBe(400);
    }

    const sixth = await deleteMe(PASSWORD);
    expect(sixth.status).toBe(429);
    expect(sixth.body).toEqual({
      error: { message: "Too many password attempts, please try again later" },
    });
    expect(
      await prisma.user.findUnique({ where: { id: customerId } }),
    ).not.toBeNull();
  });

  it("shares the limit with changing the password", async () => {
    const { cookie } = await loginAs("anna");
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .patch("/api/users/me/password")
        .set("Cookie", cookie)
        .send({ currentPassword: "wrong pass", newPassword: "new pass 2" });
      expect(res.status).toBe(400);
    }

    const res = await request(app)
      .delete("/api/users/me")
      .set("Cookie", cookie)
      .send({ password: PASSWORD });
    expect(res.status).toBe(429);
    expect(
      await prisma.user.findUnique({ where: { id: customerId } }),
    ).not.toBeNull();
  });
});

describe("PATCH /api/users/me/password", () => {
  const NEW_PASSWORD = "new pass 2";

  const changePassword = (cookie: string, body: object) =>
    request(app)
      .patch("/api/users/me/password")
      .set("Cookie", cookie)
      .send(body);
  const loginStatus = async (password: string) =>
    (
      await request(app)
        .post("/api/auth/login")
        .send({ username: "anna", password })
    ).status;
  const refreshStatus = async (refreshCookie: string) =>
    (
      await request(app)
        .post("/api/auth/refresh-token")
        .set("Cookie", refreshCookie)
    ).status;

  it("gives 401 without login", async () => {
    const res = await request(app)
      .patch("/api/users/me/password")
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(401);
  });

  it("changes the password, logs out other devices and keeps this one", async () => {
    const otherDevice = await loginAs("anna");
    const thisDevice = await loginAs("anna");

    const res = await changePassword(thisDevice.cookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: { id: customerId, username: "anna", role: Role.Customer },
    });
    expect(JSON.stringify(res.body)).not.toContain(NEW_PASSWORD);

    // This device got a new pair of cookies that works.
    const newCookies = (res.headers["set-cookie"] as unknown as string[]).map(
      (h) => h.split(";")[0]!,
    );
    const newRefresh = newCookies.find((c) => c.startsWith("refresh_token="))!;
    expect(newRefresh).not.toBe(thisDevice.refreshCookie);
    expect(await refreshStatus(newRefresh)).toBe(200);

    // Every old session ended, also the other device's.
    expect(await refreshStatus(otherDevice.refreshCookie)).toBe(401);

    // Only the new password works, and only its hash is saved.
    const saved = await prisma.user.findUniqueOrThrow({
      where: { id: customerId },
    });
    expect(saved.passwordHash).not.toContain(NEW_PASSWORD);
    expect(await verifyPassword(saved.passwordHash, NEW_PASSWORD)).toBe(true);
    expect(await loginStatus(PASSWORD)).toBe(401);
    expect(await loginStatus(NEW_PASSWORD)).toBe(200);
  });

  it("keeps spaces in the new password", async () => {
    const { cookie } = await loginAs("anna");
    const res = await changePassword(cookie, {
      currentPassword: PASSWORD,
      newPassword: " pass ",
    });
    expect(res.status).toBe(200);
    expect(await loginStatus(" pass ")).toBe(200);
    expect(await loginStatus("pass")).toBe(401);
  });

  it.each([
    [
      "a wrong current password",
      { currentPassword: "wrong pass", newPassword: NEW_PASSWORD },
      "Current password is wrong",
    ],
    [
      "the same password",
      { currentPassword: PASSWORD, newPassword: PASSWORD },
      "New password must be different from the current one",
    ],
    [
      "a short new password",
      { currentPassword: PASSWORD, newPassword: "123" },
      "Password must be at least 4 characters",
    ],
    [
      "a new password over 128 characters",
      { currentPassword: PASSWORD, newPassword: "a".repeat(129) },
      "Password must be at most 128 characters",
    ],
    [
      "no current password",
      { newPassword: NEW_PASSWORD },
      "Current password is required",
    ],
    [
      "an extra field",
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, username: "x" },
      undefined,
    ],
  ])("gives 400 for %s and changes nothing", async (_name, body, message) => {
    const { cookie, refreshCookie } = await loginAs("anna");
    const res = await changePassword(cookie, body);

    expect(res.status).toBe(400);
    if (message) {
      expect(res.body).toEqual({ error: { message } });
    }
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(await loginStatus(PASSWORD)).toBe(200);
    expect(await refreshStatus(refreshCookie)).toBe(200);
  });

  it("gives 429 after 5 failed tries, counted per account", async () => {
    const anna = await loginAs("anna");
    const wrong = { currentPassword: "wrong pass", newPassword: NEW_PASSWORD };
    for (let i = 0; i < 5; i++) {
      expect((await changePassword(anna.cookie, wrong)).status).toBe(400);
    }

    const sixth = await changePassword(anna.cookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(sixth.status).toBe(429);
    expect(sixth.body).toEqual({
      error: {
        message: "Too many password attempts, please try again later",
      },
    });

    // Another account from the same address is not blocked.
    const nick = await loginAs("nick");
    const res = await changePassword(nick.cookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(200);
  });

  // 6 changes hash 6 passwords, which is slow, so this test gets more time.
  it("does not count successful changes", { timeout: 30_000 }, async () => {
    const { cookie } = await loginAs("anna");
    let current = PASSWORD;
    for (let i = 0; i < 6; i++) {
      const next = `new pass ${i}`;
      const res = await changePassword(cookie, {
        currentPassword: current,
        newPassword: next,
      });
      expect(res.status).toBe(200);
      current = next;
    }
  });
});

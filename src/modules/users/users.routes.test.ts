import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { app } from "../../app.js";
import { prisma } from "../../config/prisma.js";
import { Role } from "../../generated/prisma/enums.js";
import { loginLimitStore } from "../auth/login-limiter.js";
import { hashPassword } from "./password.js";

const PASSWORD = "secret pass";
let customerId: string;

beforeEach(async () => {
  loginLimitStore.resetAll();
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
});

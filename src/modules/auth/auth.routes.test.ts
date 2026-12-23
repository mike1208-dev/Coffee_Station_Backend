import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../../app.js";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { Role } from "../../generated/prisma/enums.js";
import { hashPassword, verifyPassword } from "../users/password.js";
import { loginLimitStore } from "./login-limiter.js";
import { registerLimitStore } from "./register-limiter.js";

const PASSWORD = "secret pass";
let userId: string;

beforeEach(async () => {
  loginLimitStore.resetAll();
  registerLimitStore.resetAll();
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
  vi.restoreAllMocks();
  await prisma.user.deleteMany();
});

// The Set-Cookie headers of an answer, by cookie name.
const cookiesOf = (res: request.Response) => {
  const raw = res.headers["set-cookie"] as unknown as string[] | undefined;
  return Object.fromEntries(
    (raw ?? []).map((header) => {
      const [pair = ""] = header.split(";");
      const [name = "", value = ""] = pair.split("=");
      return [name, { value, header }];
    }),
  );
};

const postLogin = (body: object) =>
  request(app).post("/api/auth/login").send(body);

const loginOk = async () => {
  const res = await postLogin({ username: "nick", password: PASSWORD });
  expect(res.status).toBe(200);
  const cookies = cookiesOf(res);
  return {
    access: cookies.access_token!.value,
    refresh: cookies.refresh_token!.value,
  };
};

const postRefresh = (refreshToken?: string) => {
  const req = request(app).post("/api/auth/refresh-token");
  return refreshToken
    ? req.set("Cookie", `refresh_token=${refreshToken}`)
    : req;
};

const expectCleared = (res: request.Response) => {
  const cookies = cookiesOf(res);
  for (const name of ["access_token", "refresh_token"]) {
    expect(cookies[name]?.value).toBe("");
    expect(cookies[name]?.header).toMatch(/Expires=Thu, 01 Jan 1970/);
  }
};

const postRegister = (body: object) =>
  request(app).post("/api/auth/register").send(body);

const NEW_CUSTOMER = {
  username: "anna",
  password: "1234",
  phone: "555-9876",
};

describe("POST /api/auth/register", () => {
  it("gives 201, the new Customer, and both login cookies", async () => {
    const res = await postRegister({ ...NEW_CUSTOMER, username: " Anna " });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      user: { id: expect.any(String), username: "anna", role: Role.Customer },
    });
    const cookies = cookiesOf(res);
    expect(cookies.access_token?.header).toMatch(/HttpOnly/);
    expect(cookies.refresh_token?.value).toMatch(/^[\w-]{43}$/);
    expect(JSON.stringify(res.body)).not.toContain(cookies.access_token!.value);

    // The new refresh cookie works like one from login.
    expect((await postRefresh(cookies.refresh_token!.value)).status).toBe(200);
  });

  it("saves a Customer with only a hash of the password", async () => {
    await postRegister(NEW_CUSTOMER);

    const saved = await prisma.user.findUniqueOrThrow({
      where: { username: "anna" },
    });
    expect(saved.role).toBe(Role.Customer);
    expect(saved.phone).toBe("555-9876");
    expect(saved.passwordHash).not.toContain(NEW_CUSTOMER.password);
    expect(await verifyPassword(saved.passwordHash, "1234")).toBe(true);
  });

  it("gives 409 for a taken username in any case", async () => {
    const res = await postRegister({ ...NEW_CUSTOMER, username: "NICK" });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { message: "This username is already taken" },
    });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(await prisma.user.count()).toBe(1);
  });

  it.each([
    ["a bad username", { username: "an na" }],
    ["a short username", { username: "an" }],
    ["a short password", { password: "123" }],
    ["a missing phone", { phone: undefined }],
    ["a role field", { role: Role.Admin }],
  ])("gives 400 for %s", async (_name, change) => {
    const res = await postRegister({ ...NEW_CUSTOMER, ...change });

    expect(res.status).toBe(400);
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(await prisma.user.count()).toBe(1);
  });

  it("gives 429 after 5 attempts, even successful ones", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await postRegister({ ...NEW_CUSTOMER, username: `anna${i}` });
      expect(res.status).toBe(201);
    }

    const res = await postRegister({ ...NEW_CUSTOMER, username: "anna5" });
    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      error: { message: "Too many sign-up attempts, please try again later" },
    });
  });
});

describe("POST /api/auth/login", () => {
  it("gives 200, the user, and both cookies", async () => {
    const res = await postLogin({ username: "  NICK ", password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: { id: userId, username: "nick", role: Role.Admin },
    });

    const { access_token, refresh_token } = cookiesOf(res);
    expect(access_token?.header).toMatch(/; Max-Age=900;/);
    expect(access_token?.header).toMatch(/; Path=\/api;/);
    expect(refresh_token?.header).toMatch(/; Max-Age=604800;/);
    expect(refresh_token?.header).toMatch(/; Path=\/api\/auth;/);
    for (const cookie of [access_token, refresh_token]) {
      expect(cookie?.header).toMatch(/; HttpOnly/);
      expect(cookie?.header).toMatch(/; SameSite=Lax/);
      // Secure only on the live server (NODE_ENV=production).
      expect(cookie?.header).not.toMatch(/Secure/);
    }
  });

  it("never puts the tokens or the password hash in the body", async () => {
    const res = await postLogin({ username: "nick", password: PASSWORD });
    const body = JSON.stringify(res.body);
    const { access_token, refresh_token } = cookiesOf(res);

    expect(body).not.toContain(access_token!.value);
    expect(body).not.toContain(refresh_token!.value);
    expect(body).not.toMatch(/passwordHash|argon2/);
  });

  it("gives the same 401 for a wrong password and an unknown username", async () => {
    for (const body of [
      { username: "nick", password: "wrong pass" },
      { username: "nobody", password: PASSWORD },
    ]) {
      const res = await postLogin(body);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        error: { message: "Wrong username or password" },
      });
      expect(res.headers["set-cookie"]).toBeUndefined();
    }
  });

  it.each([
    ["no password", { username: "nick" }, "Password is required"],
    ["no username", { password: PASSWORD }, "Username is required"],
    [
      "an unknown field",
      { username: "nick", password: PASSWORD, role: "Admin" },
      "Unknown field: role",
    ],
  ])("gives 400 for %s", async (_case, body, message) => {
    const res = await postLogin(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { message } });
  });

  it("gives 415 for a body that is not JSON", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .type("form")
      .send("username=nick");
    expect(res.status).toBe(415);
  });

  it("gives 429 after 5 failed logins, but successful ones do not count", async () => {
    for (let i = 0; i < 6; i++) await loginOk();

    for (let i = 0; i < 5; i++) {
      const res = await postLogin({ username: "nick", password: "wrong pass" });
      expect(res.status).toBe(401);
    }
    const blocked = await postLogin({ username: "nick", password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: { message: "Too many login attempts, please try again later" },
    });
  });
});

describe("rate limits behind the website proxy", () => {
  const wrongLoginFrom = (headers: Record<string, string>) =>
    request(app)
      .post("/api/auth/login")
      .set(headers)
      .send({ username: "nick", password: "wrong pass" });
  const fromProxy = (visitorIp: string) => ({
    "X-Proxy-Secret": env.PROXY_SECRET,
    "X-Visitor-IP": visitorIp,
  });

  it("counts each visitor on their own", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await wrongLoginFrom(fromProxy("203.0.113.7"))).status).toBe(401);
    }
    expect((await wrongLoginFrom(fromProxy("203.0.113.7"))).status).toBe(429);
    expect((await wrongLoginFrom(fromProxy("198.51.100.1"))).status).toBe(401);
  });

  it("counts sign-ups per visitor too", async () => {
    const registerFrom = (visitorIp: string, username: string) =>
      request(app)
        .post("/api/auth/register")
        .set(fromProxy(visitorIp))
        .send({ username, password: "1234", phone: "555-9876" });

    for (let i = 0; i < 5; i++) {
      expect((await registerFrom("203.0.113.7", `anna${i}`)).status).toBe(201);
    }
    expect((await registerFrom("203.0.113.7", "anna5")).status).toBe(429);
    expect((await registerFrom("198.51.100.1", "anna6")).status).toBe(201);
  });

  it("ignores X-Visitor-IP without the right secret", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await wrongLoginFrom({
        "X-Proxy-Secret": "wrong",
        "X-Visitor-IP": `203.0.113.${i}`,
      });
      expect(res.status).toBe(401);
    }
    const res = await wrongLoginFrom({ "X-Visitor-IP": "203.0.113.99" });
    expect(res.status).toBe(429);
  });
});

describe("POST /api/auth/refresh-token", () => {
  it("gives a new pair, and the old refresh token stops working", async () => {
    const first = await loginOk();

    const res = await postRefresh(first.refresh);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: userId,
      username: "nick",
      role: Role.Admin,
    });
    const next = cookiesOf(res);
    expect(next.refresh_token?.value).toMatch(/^[\w-]{43}$/);
    expect(next.refresh_token?.value).not.toBe(first.refresh);
    expect(next.access_token?.value).toBeTruthy();

    const again = await postRefresh(first.refresh);
    expect(again.status).toBe(401);
    expect(again.body).toEqual({ error: { message: "Please log in again" } });
    expectCleared(again);
  });

  it("gives 401 and clears the cookies without a refresh cookie", async () => {
    const res = await postRefresh();
    expect(res.status).toBe(401);
    expectCleared(res);
  });

  it("keeps the cookies and the token when the database fails", async () => {
    const { refresh } = await loginOk();
    vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(
      new Error("database is down"),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await postRefresh(refresh);
    expect(res.status).toBe(500);
    expect(res.headers["set-cookie"]).toBeUndefined();

    expect((await postRefresh(refresh)).status).toBe(200);
  });
});

describe("POST /api/auth/logout", () => {
  it("gives 204, clears the cookies, and ends the refresh token", async () => {
    const { refresh } = await loginOk();

    const res = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", `refresh_token=${refresh}`);
    expect(res.status).toBe(204);
    expectCleared(res);

    expect((await postRefresh(refresh)).status).toBe(401);
  });

  it("gives 204 without a cookie", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(204);
  });
});

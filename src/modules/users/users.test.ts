import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../config/prisma.js";
import { Role } from "../../generated/prisma/enums.js";
import { hashPassword, verifyPassword } from "./password.js";
import { createUserSchema } from "./users.schema.js";
import { login, refresh } from "../auth/auth.service.js";
import { adminExists, createAdmin, resetPassword } from "./users.service.js";

// Test files run one after another (vitest.config.ts), so this file can clear the whole table.
beforeEach(async () => {
  await prisma.user.deleteMany();
});

afterEach(async () => {
  await prisma.user.deleteMany();
});

const validInput = (overrides: Record<string, unknown> = {}) =>
  createUserSchema.parse({
    username: "nick",
    phone: "555-1234",
    password: "secret pass",
    ...overrides,
  });

const issueMessages = (input: Record<string, unknown>) => {
  const result = createUserSchema.safeParse({
    username: "nick",
    phone: "555-1234",
    password: "secret pass",
    ...input,
  });
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe("password hashing", () => {
  it("matches the right password and not a wrong one", async () => {
    const hash = await hashPassword("secret pass");

    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain("secret pass");
    expect(await verifyPassword(hash, "secret pass")).toBe(true);
    expect(await verifyPassword(hash, "secret pas")).toBe(false);
    expect(await verifyPassword(hash, "Secret pass")).toBe(false);
  });
});

describe("createAdmin", () => {
  it("creates the admin and saves only a hash of the password", async () => {
    const admin = await createAdmin(validInput({ username: "  Nick " }));

    expect(admin).toEqual({
      id: expect.any(String),
      username: "nick",
      role: Role.Admin,
    });
    const saved = await prisma.user.findUniqueOrThrow({
      where: { id: admin.id },
    });
    expect(saved.phone).toBe("555-1234");
    expect(saved.passwordHash).not.toContain("secret pass");
    expect(await verifyPassword(saved.passwordHash, "secret pass")).toBe(true);
    expect(await adminExists()).toBe(true);
  });

  it("refuses a second admin", async () => {
    await createAdmin(validInput());

    await expect(
      createAdmin(validInput({ username: "other" })),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "An admin already exists",
    });
    expect(await prisma.user.count()).toBe(1);
  });

  it("creates only one admin when several run at the same time", async () => {
    const names = [
      "nick",
      "anna",
      "ben",
      "cara",
      "dave",
      "eve",
      "finn",
      "gina",
    ];
    const results = await Promise.allSettled(
      names.map((username) => createAdmin(validInput({ username }))),
    );

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.user.count()).toBe(1);
  });
});

describe("username", () => {
  it("rejects the same username in any case", async () => {
    const first = validInput({ username: "Nick" });
    const second = validInput({ username: "  NICK " });
    expect(second.username).toBe(first.username);

    await createAdmin(first);
    // createAdmin would stop at "An admin already exists", so save directly
    // to check that the database itself refuses the same username.
    await expect(
      prisma.user.create({
        data: {
          username: second.username,
          phone: second.phone,
          passwordHash: "x",
          role: Role.Admin,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("accepts letters, numbers and symbols", () => {
    // "!" and "~" are the first and last visible keyboard characters.
    expect(validInput({ username: "Nick.Smith-1_!@#~" }).username).toBe(
      "nick.smith-1_!@#~",
    );
  });

  it.each([
    ["too short", "ab", "Username must be at least 3 characters"],
    ["too long", "a".repeat(31), "Username must be at most 30 characters"],
    [
      "a space inside",
      "ni ck",
      "Username can only use English letters, numbers and symbols, with no spaces",
    ],
    [
      "a non-English letter",
      "аdmin",
      "Username can only use English letters, numbers and symbols, with no spaces",
    ],
    [
      "a control character",
      "nick\u0000",
      "Username can only use English letters, numbers and symbols, with no spaces",
    ],
  ])("rejects a username with %s", (_case, username, message) => {
    expect(issueMessages({ username })).toEqual([message]);
  });
});

describe("password rules", () => {
  it("rejects a short password", () => {
    expect(issueMessages({ password: "abc" })).toEqual([
      "Password must be at least 4 characters",
    ]);
  });

  it("rejects a password over 128 characters", () => {
    expect(issueMessages({ password: "a".repeat(129) })).toEqual([
      "Password must be at most 128 characters",
    ]);
  });

  it("keeps spaces in the password", () => {
    expect(validInput({ password: " abcd " }).password).toBe(" abcd ");
  });
});

describe("phone", () => {
  it("rejects an empty phone and control characters", () => {
    expect(issueMessages({ phone: "  " })).toEqual([
      "Phone number is required",
    ]);
    expect(issueMessages({ phone: "555\u0000" })).toEqual([
      "Phone number must not contain control characters",
    ]);
  });
});

describe("resetPassword", () => {
  const OLD_PASSWORD = "old pass";
  const NEW_PASSWORD = "new pass";
  let userId: string;

  beforeEach(async () => {
    const user = await prisma.user.create({
      data: {
        username: "anna",
        phone: "555-1111",
        passwordHash: await hashPassword(OLD_PASSWORD),
        role: Role.Customer,
      },
    });
    userId = user.id;
  });

  it("saves only the new hash, so only the new password works", async () => {
    await resetPassword("anna", NEW_PASSWORD);

    const saved = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    expect(saved.passwordHash).toMatch(/^\$argon2id\$/);
    expect(saved.passwordHash).not.toContain(NEW_PASSWORD);
    await expect(login("anna", OLD_PASSWORD)).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(login("anna", NEW_PASSWORD)).resolves.toBeTruthy();
  });

  it("ends every old login of that user only", async () => {
    const first = await login("anna", OLD_PASSWORD);
    const second = await login("anna", OLD_PASSWORD);
    const other = await prisma.user.create({
      data: {
        username: "bob",
        phone: "555-2222",
        passwordHash: await hashPassword(OLD_PASSWORD),
        role: Role.Customer,
      },
    });
    const othersLogin = await login("bob", OLD_PASSWORD);

    await resetPassword("anna", NEW_PASSWORD);

    expect(await prisma.refreshToken.count({ where: { userId } })).toBe(0);
    await expect(refresh(first.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(refresh(second.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
    // Another user's login is not touched.
    expect(
      await prisma.refreshToken.count({ where: { userId: other.id } }),
    ).toBe(1);
    await expect(refresh(othersLogin.refreshToken)).resolves.toBeTruthy();
  });

  it("rejects an unknown username and changes nothing", async () => {
    const before = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    await expect(resetPassword("nobody", NEW_PASSWORD)).rejects.toMatchObject({
      statusCode: 404,
      message: "No user with this username",
    });
    const after = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    expect(after.passwordHash).toBe(before.passwordHash);
  });
});

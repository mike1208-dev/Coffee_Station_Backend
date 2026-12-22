import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../config/prisma.js";
import { register } from "./auth.service.js";
import * as tokens from "./tokens.js";

// The real createAccessToken, wrapped so one test can make it fail.
vi.mock("./tokens.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("./tokens.js")>();
  return { ...original, createAccessToken: vi.fn(original.createAccessToken) };
});

beforeEach(async () => {
  await prisma.user.deleteMany();
});

afterEach(async () => {
  await prisma.user.deleteMany();
});

describe("register", () => {
  it("saves no user when the session cannot be started", async () => {
    vi.mocked(tokens.createAccessToken).mockRejectedValueOnce(
      new Error("signing failed"),
    );

    await expect(
      register({ username: "anna", password: "1234", phone: "555-1" }),
    ).rejects.toThrow("signing failed");
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.refreshToken.count()).toBe(0);
  });
});

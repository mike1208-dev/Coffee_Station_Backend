import type { Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Session } from "./auth.service.js";

// Loads auth.cookies.ts again with NODE_ENV set to the given value.
const loadCookies = async (nodeEnv: string) => {
  vi.resetModules();
  vi.doMock("../../config/env.js", () => ({ env: { NODE_ENV: nodeEnv } }));
  return import("./auth.cookies.js");
};

const session = { accessToken: "a", refreshToken: "r" } as Session;

afterEach(() => {
  vi.doUnmock("../../config/env.js");
  vi.resetModules();
});

describe("auth cookies", () => {
  it("are Secure and HttpOnly on the live server", async () => {
    const { setAuthCookies, clearAuthCookies } =
      await loadCookies("production");
    const res = { cookie: vi.fn(), clearCookie: vi.fn() };

    setAuthCookies(res as unknown as Response, session);
    clearAuthCookies(res as unknown as Response);

    const calls = [...res.cookie.mock.calls, ...res.clearCookie.mock.calls];
    expect(calls).toHaveLength(4);
    for (const call of calls) {
      expect(call.at(-1)).toMatchObject({ secure: true, httpOnly: true });
    }
  });

  it("are not Secure outside the live server", async () => {
    const { setAuthCookies } = await loadCookies("development");
    const res = { cookie: vi.fn() };

    setAuthCookies(res as unknown as Response, session);

    for (const call of res.cookie.mock.calls) {
      expect(call.at(-1)).toMatchObject({ secure: false, httpOnly: true });
    }
  });
});

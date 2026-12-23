import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { env } from "../config/env.js";
import { clientIp, rateLimitKey } from "./client-ip.js";

// A tiny app that answers with what clientIp and rateLimitKey see.
const testApp = express();
testApp.get("/ip", (req, res) => {
  res.json({ ip: clientIp(req), key: rateLimitKey(req) });
});

const ipFor = async (headers: Record<string, string>) =>
  (await request(testApp).get("/ip").set(headers)).body.ip as string;

// Without a trusted proxy header, supertest connects from this computer.
const DIRECT_IP = await ipFor({});

describe("clientIp", () => {
  it("uses X-Visitor-IP with the right proxy secret", async () => {
    expect(
      await ipFor({
        "X-Proxy-Secret": env.PROXY_SECRET,
        "X-Visitor-IP": "203.0.113.7",
      }),
    ).toBe("203.0.113.7");
    expect(
      await ipFor({
        "X-Proxy-Secret": env.PROXY_SECRET,
        "X-Visitor-IP": "2001:db8::1",
      }),
    ).toBe("2001:db8::1");
  });

  it.each([
    ["no secret", { "X-Visitor-IP": "203.0.113.7" }],
    [
      "a wrong secret",
      { "X-Proxy-Secret": "wrong", "X-Visitor-IP": "203.0.113.7" },
    ],
    [
      "the secret with one more character",
      {
        "X-Proxy-Secret": `${env.PROXY_SECRET}x`,
        "X-Visitor-IP": "203.0.113.7",
      },
    ],
    [
      "the secret with one character less",
      {
        "X-Proxy-Secret": env.PROXY_SECRET.slice(0, -1),
        "X-Visitor-IP": "203.0.113.7",
      },
    ],
    [
      "a visitor IP that is not an IP",
      { "X-Proxy-Secret": env.PROXY_SECRET, "X-Visitor-IP": "not-an-ip" },
    ],
    [
      "a list of IPs",
      {
        "X-Proxy-Secret": env.PROXY_SECRET,
        "X-Visitor-IP": "203.0.113.7, 198.51.100.1",
      },
    ],
    ["only the secret", { "X-Proxy-Secret": env.PROXY_SECRET }],
  ])("ignores X-Visitor-IP with %s", async (_name, headers) => {
    expect(await ipFor(headers)).toBe(DIRECT_IP);
  });
});

describe("rateLimitKey", () => {
  it("groups IPv6 addresses of one network", async () => {
    const keyFor = async (ip: string) =>
      (
        await request(testApp)
          .get("/ip")
          .set({ "X-Proxy-Secret": env.PROXY_SECRET, "X-Visitor-IP": ip })
      ).body.key as string;

    expect(await keyFor("2001:db8:0:1::1")).toBe(
      await keyFor("2001:db8:0:1::2"),
    );
    expect(await keyFor("203.0.113.7")).toBe("203.0.113.7");
  });
});

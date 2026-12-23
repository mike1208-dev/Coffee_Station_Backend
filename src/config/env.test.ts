import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.schema.js";

// Fake, only for these tests.
const JWT_SECRET = "test-secret-that-is-at-least-32-bytes";
const PROXY_SECRET = "test-proxy-secret-at-least-32-bytes";

describe("parseEnv", () => {
  it("returns typed values", () => {
    expect(
      parseEnv({
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "0",
        JWT_SECRET,
        PROXY_SECRET,
      }),
    ).toEqual({
      NODE_ENV: "test",
      PORT: 3000,
      DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
      CORS_ORIGIN: "http://localhost:5173",
      TRUST_PROXY: 0,
      JWT_SECRET,
      PROXY_SECRET,
    });
  });

  it("accepts postgres:// without ql", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgres://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "0",
        JWT_SECRET,
        PROXY_SECRET,
      }),
    ).not.toThrow();
  });

  it("keeps only the origin of CORS_ORIGIN", () => {
    const env = parseEnv({
      NODE_ENV: "test",
      PORT: "3000",
      DATABASE_URL: "postgresql://localhost/db",
      CORS_ORIGIN: "http://localhost:5173/",
      TRUST_PROXY: "0",
      JWT_SECRET,
      PROXY_SECRET,
    });

    expect(env.CORS_ORIGIN).toBe("http://localhost:5173");
  });

  it("accepts a JWT_SECRET of exactly 32 bytes", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "0",
        JWT_SECRET: "a".repeat(32),
        PROXY_SECRET: "b".repeat(32),
      }),
    ).not.toThrow();
  });

  it.each([
    [
      "missing JWT_SECRET",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "0",
      },
      /JWT_SECRET:/,
    ],
    [
      "JWT_SECRET shorter than 32 bytes",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "0",
        JWT_SECRET: "a".repeat(31),
      },
      /JWT_SECRET: Must be at least 32 bytes/,
    ],
    [
      "missing PROXY_SECRET",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "0",
        JWT_SECRET,
      },
      /PROXY_SECRET:/,
    ],
    [
      "PROXY_SECRET shorter than 32 bytes",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "0",
        JWT_SECRET,
        PROXY_SECRET: "a".repeat(31),
      },
      /PROXY_SECRET: Must be at least 32 bytes/,
    ],
    [
      "missing TRUST_PROXY",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
      },
      /TRUST_PROXY:/,
    ],
    [
      "negative TRUST_PROXY",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "-1",
      },
      /TRUST_PROXY: Too small/,
    ],
    [
      "empty TRUST_PROXY",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "",
      },
      /TRUST_PROXY:/,
    ],
    [
      "decimal TRUST_PROXY",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "http://localhost:5173",
        TRUST_PROXY: "1.5",
      },
      /TRUST_PROXY: Invalid input: expected int/,
    ],
    [
      "missing CORS_ORIGIN",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
      },
      /CORS_ORIGIN:/,
    ],
    [
      "CORS_ORIGIN that is not http or https",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
        CORS_ORIGIN: "ftp://example.com",
      },
      /CORS_ORIGIN:/,
    ],
    [
      "missing PORT",
      { NODE_ENV: "test", DATABASE_URL: "postgresql://localhost/db" },
      /PORT: Invalid input: expected number/,
    ],
    [
      "text PORT",
      {
        NODE_ENV: "test",
        PORT: "abc",
        DATABASE_URL: "postgresql://localhost/db",
      },
      /PORT: Invalid input: expected number/,
    ],
    [
      "PORT 0",
      {
        NODE_ENV: "test",
        PORT: "0",
        DATABASE_URL: "postgresql://localhost/db",
      },
      /PORT: Too small/,
    ],
    [
      "PORT above 65535",
      {
        NODE_ENV: "test",
        PORT: "70000",
        DATABASE_URL: "postgresql://localhost/db",
      },
      /PORT: Too big/,
    ],
    [
      "decimal PORT",
      {
        NODE_ENV: "test",
        PORT: "3000.5",
        DATABASE_URL: "postgresql://localhost/db",
      },
      /PORT: Invalid input: expected int/,
    ],
    [
      "missing NODE_ENV",
      { PORT: "3000", DATABASE_URL: "postgresql://localhost/db" },
      /NODE_ENV:/,
    ],
    [
      "unknown NODE_ENV",
      {
        NODE_ENV: "prod",
        PORT: "3000",
        DATABASE_URL: "postgresql://localhost/db",
      },
      /NODE_ENV:/,
    ],
    [
      "missing DATABASE_URL",
      { NODE_ENV: "test", PORT: "3000" },
      /DATABASE_URL:/,
    ],
    [
      "invalid DATABASE_URL",
      { NODE_ENV: "test", PORT: "3000", DATABASE_URL: "not-a-url" },
      /DATABASE_URL:/,
    ],
    [
      "DATABASE_URL with wrong protocol",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "mysql://localhost/db",
      },
      /DATABASE_URL:/,
    ],
    [
      "DATABASE_URL as http",
      {
        NODE_ENV: "test",
        PORT: "3000",
        DATABASE_URL: "http://example.com",
      },
      /DATABASE_URL:/,
    ],
  ])("rejects %s", (_name, source, message) => {
    expect(() => parseEnv(source)).toThrow(message);
  });
});

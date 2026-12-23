import { z } from "zod";

// At least 32 bytes, so the value cannot be guessed.
const secret = () =>
  z
    .string()
    .refine(
      (value) => Buffer.byteLength(value) >= 32,
      "Must be at least 32 bytes",
    );

// No defaults: a missing value must stop startup, not run with a guess.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: z.coerce.number().int().min(1).max(65535),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  CORS_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .transform((value) => new URL(value).origin),
  // How many proxies sit in front of the app (0 on your computer).
  // The rate limit needs it to see the real client IP.
  TRUST_PROXY: z
    .string()
    .trim()
    .min(1)
    .transform(Number)
    .pipe(z.number().int().min(0)),
  // Signs the login tokens. Make one with: openssl rand -base64 48
  JWT_SECRET: secret(),
  // Shared with the website's proxy (Cloudflare Pages). A request that carries it
  // came through the proxy, so its X-Visitor-IP header can be trusted.
  PROXY_SECRET: secret(),
});

export const parseEnv = (source: NodeJS.ProcessEnv) => {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${problems}`);
  }
  return result.data;
};

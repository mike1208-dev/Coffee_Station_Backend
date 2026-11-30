import { z } from "zod";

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

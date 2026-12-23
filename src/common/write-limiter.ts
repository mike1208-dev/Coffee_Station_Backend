import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";
import { AppError } from "./app-error.js";
import { rateLimitKey } from "./client-ip.js";

// At most 20 orders and bookings together per IP address in 15 minutes.
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;

// Counts are kept in this server's memory, so the limit only works with one server.
// Tests skip it, because the order and booking tests send many requests on purpose.
export const writeLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  limit: RATE_LIMIT_MAX_REQUESTS,
  keyGenerator: rateLimitKey,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  handler: (_req, _res, next) => {
    next(new AppError(429, "Too many requests, please try again later"));
  },
});

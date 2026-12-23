import { MemoryStore, rateLimit } from "express-rate-limit";
import { AppError } from "../../common/app-error.js";
import { rateLimitKey } from "../../common/client-ip.js";

// At most 5 failed logins per IP address in 15 minutes.
// Successful logins do not count, so a user on several devices is not blocked.
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;

// Kept in this server's memory, like the write limiter.
// Exported so the tests can start each test with a clean count.
export const loginLimitStore = new MemoryStore();

export const loginLimiter = rateLimit({
  windowMs: LOGIN_WINDOW_MS,
  limit: LOGIN_MAX_FAILURES,
  skipSuccessfulRequests: true,
  store: loginLimitStore,
  keyGenerator: rateLimitKey,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new AppError(429, "Too many login attempts, please try again later"));
  },
});

import type { Request } from "express";
import { MemoryStore, rateLimit } from "express-rate-limit";
import { AppError } from "../../common/app-error.js";

// At most 5 failed password tries per user in 15 minutes, together for
// changing the password and deleting the account, so neither can be used to
// guess the current password. Successful requests do not count.
const PASSWORD_CHANGE_WINDOW_MS = 15 * 60 * 1000;
const PASSWORD_CHANGE_MAX_FAILURES = 5;

// Kept in this server's memory, like the login limiter.
// Exported so the tests can start each test with a clean count.
export const passwordChangeLimitStore = new MemoryStore();

export const passwordChangeLimiter = rateLimit({
  windowMs: PASSWORD_CHANGE_WINDOW_MS,
  limit: PASSWORD_CHANGE_MAX_FAILURES,
  skipSuccessfulRequests: true,
  store: passwordChangeLimitStore,
  // Counted per account, not per IP: it runs after requireAuth, and a guesser
  // with a stolen session must not get more tries by changing networks.
  keyGenerator: (req: Request) => `user:${req.user?.id ?? "none"}`,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(
      new AppError(429, "Too many password attempts, please try again later"),
    );
  },
});

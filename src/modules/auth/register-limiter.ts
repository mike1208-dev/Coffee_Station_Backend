import { MemoryStore, rateLimit } from "express-rate-limit";
import { AppError } from "../../common/app-error.js";
import { rateLimitKey } from "../../common/client-ip.js";

// At most 5 register attempts per IP address in 15 minutes.
// Successful ones count too, so one IP address cannot make many accounts.
const REGISTER_WINDOW_MS = 15 * 60 * 1000;
const REGISTER_MAX_ATTEMPTS = 5;

// Kept in this server's memory, like the login limiter.
// Exported so the tests can start each test with a clean count.
export const registerLimitStore = new MemoryStore();

export const registerLimiter = rateLimit({
  windowMs: REGISTER_WINDOW_MS,
  limit: REGISTER_MAX_ATTEMPTS,
  store: registerLimitStore,
  keyGenerator: rateLimitKey,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(
      new AppError(429, "Too many sign-up attempts, please try again later"),
    );
  },
});

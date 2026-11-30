import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";
import { AppError } from "./app-error.js";

// Counts are kept in this server's memory, so the limit only works with one server.
// Tests skip it, because the order and booking tests send many requests on purpose.
export const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  handler: (_req, _res, next) => {
    next(new AppError(429, "Too many requests, please try again later"));
  },
});

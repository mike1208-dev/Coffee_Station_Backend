import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "./app-error.js";

const CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Stops other websites from using the login cookies to change data (CSRF).
// Browsers always send Origin with these requests, so a request from another
// site gives 403. Tools like curl and the tests send no Origin; they are let
// through, because they cannot use a visitor's cookies anyway.
export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.headers.origin;
  if (
    CHANGING_METHODS.has(req.method) &&
    origin !== undefined &&
    origin !== env.CORS_ORIGIN
  ) {
    next(new AppError(403, "Request from another site is not allowed"));
    return;
  }
  next();
};

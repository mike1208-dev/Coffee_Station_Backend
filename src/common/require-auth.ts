import type { RequestHandler } from "express";
import { ACCESS_COOKIE, readCookie } from "../modules/auth/auth.cookies.js";
import { type AuthUser, verifyAccessToken } from "../modules/auth/tokens.js";
import { AppError } from "./app-error.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- how Express adds fields to req
  namespace Express {
    interface Request {
      // Set by requireAuth: the logged-in user.
      user?: AuthUser;
    }
  }
}

// Lets the request through only with a valid access token, and sets req.user.
// No token, or a changed or expired one, gives 401; the frontend then calls
// POST /api/auth/refresh-token once and repeats the request.
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token = readCookie(req, ACCESS_COOKIE);
  const user = token ? await verifyAccessToken(token) : null;
  if (!user) {
    next(new AppError(401, "Please log in"));
    return;
  }
  req.user = user;
  next();
};

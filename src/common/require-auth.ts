import type { Request, RequestHandler } from "express";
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

// The logged-in user's id, for handlers behind requireAuth. Without req.user
// (requireAuth missing) it gives 401 instead of going on without a user.
export const loggedInUserId = (req: Request): string => {
  if (!req.user) {
    throw new AppError(401, "Please log in");
  }
  return req.user.id;
};

import type { RequestHandler } from "express";
import type { Role } from "../generated/prisma/enums.js";
import { AppError } from "./app-error.js";

// Use after requireAuth. A logged-in user with another role gives 403.
// Without req.user (requireAuth missing) it also gives 403, never lets the request through.
export const requireRole =
  (role: Role): RequestHandler =>
  (req, _res, next) => {
    if (req.user?.role !== role) {
      next(new AppError(403, "You are not allowed to do this"));
      return;
    }
    next();
  };

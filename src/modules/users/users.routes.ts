import { Router } from "express";
import { requireAuth } from "../../common/require-auth.js";
import {
  deleteMe,
  getMe,
  patchMe,
  patchMyPassword,
} from "./users.controller.js";
import { passwordChangeLimiter } from "./password-change-limiter.js";

export const usersRouter = Router();

// Every /api/users endpoint is about the logged-in user.
usersRouter.use(requireAuth);

usersRouter.get("/me", getMe);
usersRouter.patch("/me", patchMe);
// Both check the current password, so both share the failed-try limit.
usersRouter.delete("/me", passwordChangeLimiter, deleteMe);
usersRouter.patch("/me/password", passwordChangeLimiter, patchMyPassword);

import { Router } from "express";
import { requireAuth } from "../../common/require-auth.js";
import { deleteMe, getMe, patchMe } from "./users.controller.js";

export const usersRouter = Router();

// Every /api/users endpoint is about the logged-in user.
usersRouter.use(requireAuth);

usersRouter.get("/me", getMe);
usersRouter.patch("/me", patchMe);
usersRouter.delete("/me", deleteMe);

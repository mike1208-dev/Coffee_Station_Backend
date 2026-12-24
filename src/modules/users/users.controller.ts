import type { Request, Response } from "express";
import { AppError } from "../../common/app-error.js";
import { validate } from "../../common/validate.js";
import { clearAuthCookies } from "../auth/auth.cookies.js";
import { deleteAccountSchema, updateProfileSchema } from "./users.schema.js";
import { deleteAccount, getProfile, updatePhone } from "./users.service.js";

// requireAuth runs first on this router, so req.user is always set here.
const userIdOf = (req: Request): string => {
  if (!req.user) {
    throw new AppError(401, "Please log in");
  }
  return req.user.id;
};

export const getMe = async (req: Request, res: Response) => {
  res.json({ user: await getProfile(userIdOf(req)) });
};

export const patchMe = async (req: Request, res: Response) => {
  const userId = userIdOf(req);
  const { phone } = validate(updateProfileSchema, req.body);
  res.json({ user: await updatePhone(userId, phone) });
};

// The account is gone, so the browser drops the login cookies too.
export const deleteMe = async (req: Request, res: Response) => {
  const userId = userIdOf(req);
  const { password } = validate(deleteAccountSchema, req.body);
  await deleteAccount(userId, password);
  clearAuthCookies(res);
  res.status(204).end();
};

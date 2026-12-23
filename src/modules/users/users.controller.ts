import type { Request, Response } from "express";
import { AppError } from "../../common/app-error.js";
import { validate } from "../../common/validate.js";
import { clearAuthCookies, setAuthCookies } from "../auth/auth.cookies.js";
import { changePassword } from "../auth/auth.service.js";
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from "./users.schema.js";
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

// Other devices are logged out; this one gets new cookies and stays logged in.
export const patchMyPassword = async (req: Request, res: Response) => {
  const userId = userIdOf(req);
  const { currentPassword, newPassword } = validate(
    changePasswordSchema,
    req.body,
  );
  const session = await changePassword(userId, currentPassword, newPassword);
  setAuthCookies(res, session);
  res.status(200).json({ user: session.user });
};

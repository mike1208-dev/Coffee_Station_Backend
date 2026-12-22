import type { Request, Response } from "express";
import { AppError } from "../../common/app-error.js";
import { validate } from "../../common/validate.js";
import {
  clearAuthCookies,
  readCookie,
  REFRESH_COOKIE,
  setAuthCookies,
} from "./auth.cookies.js";
import { createUserSchema } from "../users/users.schema.js";
import { loginSchema } from "./auth.schema.js";
import {
  login,
  logout,
  refresh,
  register,
  SESSION_ENDED_MESSAGE,
} from "./auth.service.js";

// The tokens go only into HttpOnly cookies, never into the answer body.
export const postLogin = async (req: Request, res: Response) => {
  const { username, password } = validate(loginSchema, req.body);
  const session = await login(username, password);
  setAuthCookies(res, session);
  res.status(200).json({ user: session.user });
};

// A new Customer is logged in at once, with the same cookies as login.
export const postRegister = async (req: Request, res: Response) => {
  const session = await register(validate(createUserSchema, req.body));
  setAuthCookies(res, session);
  res.status(201).json({ user: session.user });
};

export const postRefreshToken = async (req: Request, res: Response) => {
  const refreshToken = readCookie(req, REFRESH_COOKIE);
  try {
    if (!refreshToken) {
      throw new AppError(401, SESSION_ENDED_MESSAGE);
    }
    const session = await refresh(refreshToken);
    setAuthCookies(res, session);
    res.status(200).json({ user: session.user });
  } catch (error) {
    // Only a 401 means the cookies no longer work. After another error, such
    // as a database hiccup, the token is still valid, so the cookies stay.
    if (error instanceof AppError && error.statusCode === 401) {
      clearAuthCookies(res);
    }
    throw error;
  }
};

export const postLogout = async (req: Request, res: Response) => {
  const refreshToken = readCookie(req, REFRESH_COOKIE);
  if (refreshToken) {
    await logout(refreshToken);
  }
  clearAuthCookies(res);
  res.status(204).end();
};

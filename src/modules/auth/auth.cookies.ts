import type { CookieOptions, Request, Response } from "express";
import { env } from "../../config/env.js";
import type { Session } from "./auth.service.js";
import { ACCESS_TOKEN_MINUTES, REFRESH_TOKEN_DAYS } from "./tokens.js";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";

// HttpOnly: page scripts cannot read the tokens. Secure: HTTPS only on the live server.
// SameSite=Lax works once the website and the API are on the same site (frontend #53).
const baseOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
};
const accessOptions: CookieOptions = { ...baseOptions, path: "/api" };
// The refresh token is sent only to the login, refresh and logout routes.
const refreshOptions: CookieOptions = { ...baseOptions, path: "/api/auth" };

export const setAuthCookies = (res: Response, session: Session): void => {
  res.cookie(ACCESS_COOKIE, session.accessToken, {
    ...accessOptions,
    maxAge: ACCESS_TOKEN_MINUTES * 60 * 1000,
  });
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    ...refreshOptions,
    maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
  });
};

export const clearAuthCookies = (res: Response): void => {
  res.clearCookie(ACCESS_COOKIE, accessOptions);
  res.clearCookie(REFRESH_COOKIE, refreshOptions);
};

// The cookie value if it is a non-empty string, otherwise undefined.
export const readCookie = (req: Request, name: string): string | undefined => {
  const value: unknown = req.cookies?.[name];
  return typeof value === "string" && value !== "" ? value : undefined;
};

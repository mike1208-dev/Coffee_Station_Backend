import { Router } from "express";
import { postLogin, postLogout, postRefreshToken } from "./auth.controller.js";
import { loginLimiter } from "./login-limiter.js";

export const authRouter = Router();

authRouter.post("/login", loginLimiter, postLogin);
authRouter.post("/refresh-token", postRefreshToken);
authRouter.post("/logout", postLogout);

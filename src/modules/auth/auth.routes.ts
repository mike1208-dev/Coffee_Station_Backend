import { Router } from "express";
import {
  postLogin,
  postLogout,
  postRefreshToken,
  postRegister,
} from "./auth.controller.js";
import { loginLimiter } from "./login-limiter.js";
import { registerLimiter } from "./register-limiter.js";

export const authRouter = Router();

authRouter.post("/register", registerLimiter, postRegister);
authRouter.post("/login", loginLimiter, postLogin);
authRouter.post("/refresh-token", postRefreshToken);
authRouter.post("/logout", postLogout);

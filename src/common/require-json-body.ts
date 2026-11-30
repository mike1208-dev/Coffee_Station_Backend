import type { RequestHandler } from "express";
import { AppError } from "./app-error.js";

// The API only reads JSON. A request with no body is left to validation, which returns 400.
export const requireJsonBody: RequestHandler = (req, _res, next) => {
  if (req.method === "POST" && req.is("application/json") === false) {
    next(new AppError(415, "Unsupported content type"));
    return;
  }
  next();
};

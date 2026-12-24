import type { RequestHandler } from "express";
import { AppError } from "./app-error.js";

// The methods that can carry a body.
const BODY_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// The API only reads JSON. A request with no body is left to validation, which returns 400.
export const requireJsonBody: RequestHandler = (req, _res, next) => {
  // Browsers send an empty POST with "Content-Length: 0".
  const isEmpty = req.headers["content-length"] === "0";
  if (
    BODY_METHODS.has(req.method) &&
    !isEmpty &&
    req.is("application/json") === false
  ) {
    next(new AppError(415, "Unsupported content type"));
    return;
  }
  next();
};

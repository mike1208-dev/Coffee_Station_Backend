import { Router } from "express";
import { requireAuth } from "../../common/require-auth.js";
import { writeLimiter } from "../../common/write-limiter.js";
import { postOrder } from "./orders.controller.js";

export const ordersRouter = Router();

// The limiter comes first, so requests without a login are counted too.
ordersRouter.post("/", writeLimiter, requireAuth, postOrder);

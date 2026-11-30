import { Router } from "express";
import { writeLimiter } from "../../common/write-limiter.js";
import { postOrder } from "./orders.controller.js";

export const ordersRouter = Router();

ordersRouter.post("/", writeLimiter, postOrder);

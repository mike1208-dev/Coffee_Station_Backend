import type { Request, Response } from "express";
import { loggedInUserId } from "../../common/require-auth.js";
import { validate } from "../../common/validate.js";
import { toOrderResponse } from "./orders.response.js";
import { createOrderSchema } from "./orders.schema.js";
import { createOrder } from "./orders.service.js";

export async function postOrder(req: Request, res: Response) {
  const input = validate(createOrderSchema, req.body);
  const order = await createOrder(loggedInUserId(req), input);
  res.status(201).json(toOrderResponse(order));
}

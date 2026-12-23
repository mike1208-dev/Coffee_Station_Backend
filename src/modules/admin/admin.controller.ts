import type { Request, Response } from "express";
import { validate } from "../../common/validate.js";
import { toOrderResponse } from "../orders/orders.response.js";
import {
  adminBookingsQuerySchema,
  adminOrdersQuerySchema,
} from "./admin.schema.js";
import { listBookingsOfDay, listOrders } from "./admin.service.js";

export const getBookingsOfDay = async (req: Request, res: Response) => {
  const query = validate(adminBookingsQuerySchema, req.query);
  res.json(await listBookingsOfDay(query));
};

export const getOrders = async (req: Request, res: Response) => {
  const query = validate(adminOrdersQuerySchema, req.query);
  const orders = await listOrders(query);
  res.json(orders.map(toOrderResponse));
};

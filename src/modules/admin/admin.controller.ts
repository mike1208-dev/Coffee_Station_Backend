import type { Request, Response } from "express";
import { validate } from "../../common/validate.js";
import { adminBookingsQuerySchema } from "./admin.schema.js";
import { listBookingsOfDay } from "./admin.service.js";

export const getBookingsOfDay = async (req: Request, res: Response) => {
  const query = validate(adminBookingsQuerySchema, req.query);
  res.json(await listBookingsOfDay(query));
};

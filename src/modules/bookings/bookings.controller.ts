import type { Request, Response } from "express";
import { loggedInUserId } from "../../common/require-auth.js";
import { validate } from "../../common/validate.js";
import { createBooking } from "./bookings.service.js";
import { createBookingSchema } from "./bookings.schema.js";

export async function postBooking(req: Request, res: Response) {
  const input = validate(createBookingSchema, req.body);
  const booking = await createBooking(loggedInUserId(req), input);
  res.status(201).json(booking);
}

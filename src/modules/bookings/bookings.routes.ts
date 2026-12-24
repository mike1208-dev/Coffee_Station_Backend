import { Router } from "express";
import { requireAuth } from "../../common/require-auth.js";
import { writeLimiter } from "../../common/write-limiter.js";
import { postBooking } from "./bookings.controller.js";

export const bookingsRouter = Router();

// The limiter comes first, so requests without a login are counted too.
bookingsRouter.post("/", writeLimiter, requireAuth, postBooking);

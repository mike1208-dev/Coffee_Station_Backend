import { Router } from "express";
import { writeLimiter } from "../../common/write-limiter.js";
import { postBooking } from "./bookings.controller.js";

export const bookingsRouter = Router();

bookingsRouter.post("/", writeLimiter, postBooking);

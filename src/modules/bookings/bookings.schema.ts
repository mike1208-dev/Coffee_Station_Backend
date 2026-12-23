import { z } from "zod";
import { multiLineText } from "../../common/text.js";
import { BookingTime } from "../../generated/prisma/enums.js";
import { today } from "../../common/dates.js";

const MAX_GUESTS = 10;
const NOTE_MAX_LENGTH = 500;
const GUESTS_MESSAGE = `Number of guests must be a whole number from 1 to ${MAX_GUESTS}`;

// No name or phone: the server copies them from the logged-in user, and the
// strict schema rejects them if they are sent.
export const createBookingSchema = z
  .object({
    date: z.iso
      .date({ error: "Date must be a valid date (YYYY-MM-DD)" })
      .refine((date) => date >= today(), "Date cannot be in the past")
      .transform((date) => new Date(date)),
    time: z.enum(BookingTime, {
      error: "Time must be Morning, Afternoon or Evening",
    }),
    guestCount: z
      .int({ error: GUESTS_MESSAGE })
      .positive(GUESTS_MESSAGE)
      .max(MAX_GUESTS, GUESTS_MESSAGE),
    note: multiLineText("Note", NOTE_MAX_LENGTH).optional(),
  })
  .strict();

import { z } from "zod";
import {
  multiLineText,
  NAME_MAX_LENGTH,
  oneLineText,
  PHONE_MAX_LENGTH,
} from "../../common/text.js";
import { BookingTime } from "../../generated/prisma/enums.js";

// "Today" is the calendar day in the server's local timezone.
function today() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

const MAX_GUESTS = 10;
const NOTE_MAX_LENGTH = 500;
const GUESTS_MESSAGE = `Number of guests must be a whole number from 1 to ${MAX_GUESTS}`;

export const createBookingSchema = z
  .object({
    name: oneLineText("Name", NAME_MAX_LENGTH),
    phone: oneLineText("Phone number", PHONE_MAX_LENGTH),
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

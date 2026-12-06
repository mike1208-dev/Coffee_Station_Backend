import { z } from "zod";
import { multiLineText, oneLineText } from "../../common/text.js";
import { BookingTime } from "../../generated/prisma/enums.js";

// "Today" is the calendar day in the server's local timezone.
function today() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export const createBookingSchema = z
  .object({
    name: oneLineText(100),
    phone: oneLineText(30),
    date: z.iso
      .date()
      .refine((date) => date >= today(), "Date cannot be in the past")
      .transform((date) => new Date(date)),
    time: z.enum(BookingTime),
    guestCount: z.int().positive().max(10),
    note: multiLineText(500).optional(),
  })
  .strict();

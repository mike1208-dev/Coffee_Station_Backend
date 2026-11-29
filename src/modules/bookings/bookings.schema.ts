import { z } from "zod";

// "Today" is the calendar day in the server's local timezone.
function today() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export const createBookingSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(1).max(30),
    date: z.iso
      .date()
      .refine((date) => date >= today(), "Date cannot be in the past")
      .transform((date) => new Date(date)),
    time: z.enum(["Morning", "Afternoon", "Evening"]),
    guestCount: z.int().positive().max(10),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

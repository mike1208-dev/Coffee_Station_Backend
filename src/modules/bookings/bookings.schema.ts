import { z } from "zod";

export const createBookingSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(1).max(30),
    date: z.coerce.date().refine((date) => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return date >= today;
    }, "Date cannot be in the past"),
    time: z.enum(["Morning", "Afternoon", "Evening"]),
    guestCount: z.int().positive().max(10),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

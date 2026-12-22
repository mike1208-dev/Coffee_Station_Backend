import { z } from "zod";
import { today } from "../../common/dates.js";
import { paginationFields } from "../../common/pagination.js";

const DATE_MESSAGE = "Date must be a valid date (YYYY-MM-DD)";

// GET /api/admin/bookings?date=&limit=&page=
// `date` is any valid day (past days too), and today when it is left out.
export const adminBookingsQuerySchema = z.object({
  date: z.iso
    .date({ error: DATE_MESSAGE })
    // The database has no year 0000, so it would give a 500 instead of a 400.
    .refine((date) => date >= "0001-01-01", DATE_MESSAGE)
    .default(today)
    .transform((date) => new Date(date)),
  ...paginationFields,
});

export type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;

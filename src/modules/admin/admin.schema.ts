import { z } from "zod";
import { today } from "../../common/dates.js";
import { paginationFields } from "../../common/pagination.js";

// GET /api/admin/bookings?date=&limit=&page=
// `date` is any valid day (past days too), and today when it is left out.
export const adminBookingsQuerySchema = z.object({
  date: z.iso
    .date({ error: "Date must be a valid date (YYYY-MM-DD)" })
    .default(today)
    .transform((date) => new Date(date)),
  ...paginationFields,
});

export type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;

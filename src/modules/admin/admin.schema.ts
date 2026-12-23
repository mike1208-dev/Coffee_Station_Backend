import { z } from "zod";
import { today } from "../../common/dates.js";
import { paginationFields } from "../../common/pagination.js";

const DATE_MESSAGE = "Date must be a valid date (YYYY-MM-DD)";

// Any valid day as YYYY-MM-DD, past days too.
const dateField = z.iso
  .date({ error: DATE_MESSAGE })
  // The database has no year 0000, so it would give a 500 instead of a 400.
  .refine((date) => date >= "0001-01-01", DATE_MESSAGE);

// GET /api/admin/bookings?date=&limit=&page=
// `date` is today when it is left out.
export const adminBookingsQuerySchema = z.object({
  date: dateField.default(today).transform((date) => new Date(date)),
  ...paginationFields,
});

export type AdminBookingsQuery = z.infer<typeof adminBookingsQuerySchema>;

// GET /api/admin/orders?date=&limit=&page=
// Without `date`, all orders.
export const adminOrdersQuerySchema = z.object({
  date: dateField.optional(),
  ...paginationFields,
});

export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;

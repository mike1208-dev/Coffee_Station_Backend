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

// Every time zone is from UTC+14 to UTC-12, so getTimezoneOffset() is from -840 to 720.
const MIN_OFFSET = -840;
const MAX_OFFSET = 720;
const OFFSET_MESSAGE = `Offset must be a whole number from ${MIN_OFFSET} to ${MAX_OFFSET}`;

// The admin's time zone in minutes, like the browser's getTimezoneOffset()
// (Tokyo is -540, Los Angeles 480 in winter). Only digits and a minus sign,
// so "1.5", "1e2" and " 5" are rejected.
const offsetField = z
  .string({ error: OFFSET_MESSAGE })
  .regex(/^-?\d+$/, OFFSET_MESSAGE)
  .transform(Number)
  .pipe(
    z.number().min(MIN_OFFSET, OFFSET_MESSAGE).max(MAX_OFFSET, OFFSET_MESSAGE),
  );

// GET /api/admin/orders?date=&offset=&limit=&page=
// Without `date`, all orders. With `offset`, `date` is the admin's day, not the
// server's. `offset` without `date` changes nothing.
export const adminOrdersQuerySchema = z.object({
  date: dateField.optional(),
  offset: offsetField.optional(),
  ...paginationFields,
});

export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;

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

// Today every time zone is from UTC+14 to UTC-12 (-840 to 720), but for old
// dates (before about 1850) the browser uses the old local time, e.g. 956 in
// Manila or -914 in Metlakatla. One day either way covers all of them.
const MAX_OFFSET = 24 * 60;

// A time zone in minutes, like the browser's getTimezoneOffset() (Tokyo is -540,
// Los Angeles 480 in winter). Only digits and a minus sign, so "1.5", "1e2" and
// " 5" are rejected.
const offsetField = (name: string) => {
  const message = `${name} must be a whole number from ${-MAX_OFFSET} to ${MAX_OFFSET}`;
  return z
    .string({ error: message })
    .regex(/^-?\d+$/, message)
    .transform(Number)
    .pipe(z.number().min(-MAX_OFFSET, message).max(MAX_OFFSET, message));
};

// GET /api/admin/orders?date=&offset=&endOffset=&limit=&page=
// Without `date`, all orders. With `offset`, `date` is the admin's day, not the
// server's: `offset` is the time zone at its midnight, and `endOffset` at the
// next midnight (they differ on a summer time change day; default `offset`).
// Without `date`, both change nothing; `endOffset` without `offset` too.
export const adminOrdersQuerySchema = z.object({
  date: dateField.optional(),
  offset: offsetField("Offset").optional(),
  endOffset: offsetField("End offset").optional(),
  ...paginationFields,
});

export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;

import { toTakeSkip } from "../../common/pagination.js";
import { prisma } from "../../config/prisma.js";
import type { AdminBookingsQuery, AdminOrdersQuery } from "./admin.schema.js";

// The bookings of one day: Morning, then Afternoon, then Evening (the enum's order).
// In one time slot the earliest booking comes first; id breaks ties, so pages never overlap.
export const listBookingsOfDay = ({ date, limit, page }: AdminBookingsQuery) =>
  prisma.booking.findMany({
    where: { date },
    orderBy: [{ time: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    ...toTakeSkip({ limit, page }),
  });

// The first moment the database can store (it has no year 0000).
const FIRST_MOMENT = new Date("0001-01-01T00:00:00.000Z");

const DAY_MS = 24 * 60 * 60 * 1000;

// From midnight to the next midnight of that day. With `offset` (minutes, like
// getTimezoneOffset()), midnight is in the admin's time zone; without it, in the
// server's (the same "day" as today() uses).
// `endOffset` is the time zone at the next midnight: on a summer time change day
// it differs, and the day is 23 or 25 hours. Without it the day is 24 hours.
const dayRange = (date: string, offset?: number, endOffset?: number) => {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  let start: Date;
  let end: Date;
  if (offset === undefined) {
    start = new Date(year, month - 1, day);
    // setFullYear, because new Date() reads years 0-99 as 1900-1999.
    start.setFullYear(year);
    end = new Date(start);
    end.setDate(end.getDate() + 1);
  } else {
    const utcMidnight = new Date(Date.UTC(year, month - 1, day));
    // setUTCFullYear, because Date.UTC() reads years 0-99 as 1900-1999 too.
    utcMidnight.setUTCFullYear(year);
    start = new Date(utcMidnight.getTime() + offset * 60_000);
    end = new Date(
      utcMidnight.getTime() + DAY_MS + (endOffset ?? offset) * 60_000,
    );
  }
  // East of UTC, midnight on 0001-01-01 is still in year 0000 in UTC.
  return { gte: start < FIRST_MOMENT ? FIRST_MOMENT : start, lt: end };
};

// All orders, or the orders made on one day: newest first, with their items.
// id breaks ties, so pages never overlap.
export const listOrders = ({
  date,
  offset,
  endOffset,
  limit,
  page,
}: AdminOrdersQuery) =>
  prisma.order.findMany({
    where: date ? { createdAt: dayRange(date, offset, endOffset) } : undefined,
    include: { items: { orderBy: { id: "asc" } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...toTakeSkip({ limit, page }),
  });

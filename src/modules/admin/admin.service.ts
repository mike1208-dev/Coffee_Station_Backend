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

// From midnight to the next midnight of that day, in the server's timezone
// (the same "day" as today() uses).
const dayRange = (date: string) => {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const start = new Date(year, month - 1, day);
  // setFullYear, because new Date() reads years 0-99 as 1900-1999.
  start.setFullYear(year);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  // East of UTC, midnight on 0001-01-01 is still in year 0000 in UTC.
  return { gte: start < FIRST_MOMENT ? FIRST_MOMENT : start, lt: end };
};

// All orders, or the orders made on one day: newest first, with their items.
// id breaks ties, so pages never overlap.
export const listOrders = ({ date, limit, page }: AdminOrdersQuery) =>
  prisma.order.findMany({
    where: date ? { createdAt: dayRange(date) } : undefined,
    include: { items: { orderBy: { id: "asc" } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...toTakeSkip({ limit, page }),
  });

import { toTakeSkip } from "../../common/pagination.js";
import { prisma } from "../../config/prisma.js";
import type { AdminBookingsQuery } from "./admin.schema.js";

// The bookings of one day: Morning, then Afternoon, then Evening (the enum's order).
// In one time slot the earliest booking comes first; id breaks ties, so pages never overlap.
export const listBookingsOfDay = ({ date, limit, page }: AdminBookingsQuery) =>
  prisma.booking.findMany({
    where: { date },
    orderBy: [{ time: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    ...toTakeSkip({ limit, page }),
  });

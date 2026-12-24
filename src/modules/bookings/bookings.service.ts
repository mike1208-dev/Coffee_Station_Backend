import { AppError } from "../../common/app-error.js";
import { prisma } from "../../config/prisma.js";
import type { BookingTime } from "../../generated/prisma/enums.js";
import {
  getCustomerDetails,
  rethrowIfUserGone,
} from "../users/customer-details.js";

interface CreateBookingInput {
  date: Date;
  time: BookingTime;
  guestCount: number;
  note?: string;
}

const MAX_GUESTS_PER_SLOT = 40;

// The booking belongs to `userId`, from the access token (never from the body).
export async function createBooking(userId: string, input: CreateBookingInput) {
  try {
    return await prisma.$transaction(async (tx) => {
      const customer = await getCustomerDetails(tx, userId);

      // One booking at a time per date and time. Released when the transaction ends.
      const slot = `${input.date.toISOString()} ${input.time}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${slot}))`;

      const { _sum } = await tx.booking.aggregate({
        where: { date: input.date, time: input.time },
        _sum: { guestCount: true },
      });

      const currentGuests = _sum.guestCount ?? 0;
      if (currentGuests + input.guestCount > MAX_GUESTS_PER_SLOT) {
        throw new AppError(409, "This time slot is fully booked");
      }

      return tx.booking.create({
        data: {
          name: customer.name,
          phone: customer.phone,
          userId: customer.userId,
          date: input.date,
          time: input.time,
          guestCount: input.guestCount,
          note: input.note,
        },
      });
    });
  } catch (error) {
    return rethrowIfUserGone(error, userId);
  }
}

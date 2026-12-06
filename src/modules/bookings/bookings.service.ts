import { AppError } from "../../common/app-error.js";
import { prisma } from "../../config/prisma.js";
import type { BookingTime } from "../../generated/prisma/enums.js";

interface CreateBookingInput {
  name: string;
  phone: string;
  date: Date;
  time: BookingTime;
  guestCount: number;
  note?: string;
}

const MAX_GUESTS_PER_SLOT = 40;

export async function createBooking(input: CreateBookingInput) {
  return prisma.$transaction(async (tx) => {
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
        name: input.name,
        phone: input.phone,
        date: input.date,
        time: input.time,
        guestCount: input.guestCount,
        note: input.note,
      },
    });
  });
}

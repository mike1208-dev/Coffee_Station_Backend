import { AppError } from "../../common/app-error.js";
import { prisma } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";

// The account was deleted after the access token was made: the session is over.
const sessionEnded = () => new AppError(401, "Please log in");

// What a new order or booking copies from the logged-in user: their id, their
// username as the name and their current phone. A copy (like product names and
// prices), so a later phone change does not change old orders.
// `db` can be a transaction, so the booking reads it inside its own.
export const getCustomerDetails = async (
  db: Prisma.TransactionClient,
  userId: string,
) => {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, phone: true },
  });
  if (!user) {
    throw sessionEnded();
  }
  return { userId: user.id, name: user.username, phone: user.phone };
};

// Saving can still fail with P2003 (a reference to a missing row) if the user
// deleted their account between the read above and the save. Then it is 401
// like above; any other error is thrown as it is.
export const rethrowIfUserGone = async (
  error: unknown,
  userId: string,
): Promise<never> => {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2003" &&
    !(await prisma.user.findUnique({ where: { id: userId } }))
  ) {
    throw sessionEnded();
  }
  throw error;
};

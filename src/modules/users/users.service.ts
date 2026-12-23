import { AppError } from "../../common/app-error.js";
import { prisma } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { Role } from "../../generated/prisma/enums.js";
import { hashPassword } from "./password.js";
import type { CreateUserInput } from "./users.schema.js";

export const USERNAME_TAKEN_MESSAGE = "This username is already taken";

// The only unique value on User besides its new id is the username.
const isDuplicateUsername = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002" &&
  error.meta?.modelName === "User";

export const adminExists = async (): Promise<boolean> =>
  (await prisma.user.count({ where: { role: Role.Admin } })) > 0;

// Any fixed number works; it only has to be the same for every createAdmin call.
const CREATE_ADMIN_LOCK = 45;

// There is only one admin. Never returns or logs the password or its hash.
export const createAdmin = async (input: CreateUserInput) => {
  // Hash first: it is slow, and the lock below should be held only briefly.
  const passwordHash = await hashPassword(input.password);

  try {
    return await prisma.$transaction(async (tx) => {
      // Two runs at the same time wait here one after the other,
      // so the second one sees the first admin and stops.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CREATE_ADMIN_LOCK})`;
      if ((await tx.user.count({ where: { role: Role.Admin } })) > 0) {
        throw new AppError(409, "An admin already exists");
      }
      return tx.user.create({
        data: {
          username: input.username,
          phone: input.phone,
          passwordHash,
          role: Role.Admin,
        },
        select: { id: true, username: true, role: true },
      });
    });
  } catch (error) {
    if (isDuplicateUsername(error)) {
      throw new AppError(409, USERNAME_TAKEN_MESSAGE);
    }
    throw error;
  }
};

interface NewCustomer {
  username: string;
  phone: string;
  passwordHash: string;
}

// The role is always Customer: it is set here and never read from the request.
// `db` can be a transaction, so register can start the session in the same one.
export const createCustomer = async (
  db: Prisma.TransactionClient,
  { username, phone, passwordHash }: NewCustomer,
) => {
  try {
    return await db.user.create({
      data: { username, phone, passwordHash, role: Role.Customer },
      select: { id: true, username: true, role: true },
    });
  } catch (error) {
    if (isDuplicateUsername(error)) {
      throw new AppError(409, USERNAME_TAKEN_MESSAGE);
    }
    throw error;
  }
};

// For the reset-password script: the admin sets a new password for a user
// who forgot theirs. Every old login of that user ends.
// `username` must already be trimmed and lowercased (usernameSchema does it).
export const resetPassword = async (username: string, newPassword: string) => {
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    throw new AppError(404, "No user with this username");
  }
  // Hash first: it is slow, and the transaction should stay short.
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
  ]);
  return { username: user.username };
};

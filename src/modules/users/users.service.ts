import { AppError } from "../../common/app-error.js";
import { prisma } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { Role } from "../../generated/prisma/enums.js";
import { hashPassword } from "./password.js";
import type { CreateUserInput } from "./users.schema.js";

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
      throw new AppError(409, "This username is already taken");
    }
    throw error;
  }
};

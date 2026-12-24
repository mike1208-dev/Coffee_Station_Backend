import { AppError } from "../../common/app-error.js";
import { prisma } from "../../config/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { Role } from "../../generated/prisma/enums.js";
import { hashPassword, verifyPassword } from "../users/password.js";
import type { CreateUserInput } from "../users/users.schema.js";
import { createCustomer } from "../users/users.service.js";
import {
  createAccessToken,
  createRefreshToken,
  hashToken,
  REFRESH_TOKEN_DAYS,
} from "./tokens.js";

export const WRONG_LOGIN_MESSAGE = "Wrong username or password";
export const SESSION_ENDED_MESSAGE = "Please log in again";

const DAY_MS = 24 * 60 * 60 * 1000;

// Checked when the username is unknown, so a wrong username takes as long
// as a wrong password and the answer time does not tell which one it was.
const dummyHash = hashPassword("dummy password, never used to log in");

type Db = Prisma.TransactionClient;

interface SessionUser {
  id: string;
  username: string;
  role: Role;
}

export interface Session {
  user: SessionUser;
  accessToken: string;
  refreshToken: string;
}

const toSessionUser = ({ id, username, role }: SessionUser): SessionUser => ({
  id,
  username,
  role,
});

// Saves the hash of a new refresh token and makes a new access token.
// Login and refresh both come here, so old expired tokens of this user are
// deleted here too, even for a user who never logs in again.
const startSession = async (db: Db, user: SessionUser): Promise<Session> => {
  await db.refreshToken.deleteMany({
    where: { userId: user.id, expiresAt: { lte: new Date() } },
  });
  const refreshToken = createRefreshToken();
  await db.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_DAYS * DAY_MS),
    },
  });
  const accessToken = await createAccessToken({ id: user.id, role: user.role });
  return { user: toSessionUser(user), accessToken, refreshToken };
};

// `username` must already be trimmed and lowercased (the login schema does it).
export const login = async (
  username: string,
  password: string,
): Promise<Session> => {
  const user = await prisma.user.findUnique({ where: { username } });
  const passwordMatches = await verifyPassword(
    user?.passwordHash ?? (await dummyHash),
    password,
  );
  if (!user || !passwordMatches) {
    throw new AppError(401, WRONG_LOGIN_MESSAGE);
  }
  return startSession(prisma, user);
};

// Makes a new Customer and logs them in. The user and the first refresh token
// are saved in one transaction, so there is never a user without a session.
export const register = async (input: CreateUserInput): Promise<Session> => {
  // Hash first: it is slow, and the transaction should stay short.
  const passwordHash = await hashPassword(input.password);
  return prisma.$transaction(async (tx) => {
    const user = await createCustomer(tx, {
      username: input.username,
      phone: input.phone,
      passwordHash,
    });
    return startSession(tx, user);
  });
};

// Swaps a refresh token for a new pair. A token can be used only once:
// using it again means someone copied it, so all of that user's tokens end.
export const refresh = async (refreshToken: string): Promise<Session> => {
  const tokenHash = hashToken(refreshToken);

  const result = await prisma.$transaction(async (tx) => {
    const saved = await tx.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!saved || saved.expiresAt <= new Date()) {
      return null;
    }

    // Only one request can mark the token as used, even at the same moment.
    const marked = await tx.refreshToken.updateMany({
      where: { id: saved.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (marked.count === 0) {
      await tx.refreshToken.deleteMany({ where: { userId: saved.userId } });
      return null;
    }
    return startSession(tx, saved.user);
  });

  // Thrown outside the transaction, so deleting the tokens above is kept.
  if (!result) {
    throw new AppError(401, SESSION_ENDED_MESSAGE);
  }
  return result;
};

// Ends one session. Nothing happens if the token is unknown or already gone.
export const logout = async (refreshToken: string): Promise<void> => {
  await prisma.refreshToken.deleteMany({
    where: { tokenHash: hashToken(refreshToken) },
  });
};

// Saves a new password and ends every session of the user (all other devices
// are logged out). The device that asked gets a new session at once, so it
// stays logged in. 400 (not 401) for a wrong current password: the frontend
// reads 401 as "session ended".
export const changePassword = async (
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<Session> => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(401, "Please log in");
  }
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new AppError(400, "Current password is wrong");
  }
  if (newPassword === currentPassword) {
    throw new AppError(
      400,
      "New password must be different from the current one",
    );
  }

  // Hash first: it is slow, and the transaction should stay short.
  const passwordHash = await hashPassword(newPassword);
  return prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.refreshToken.deleteMany({ where: { userId } });
    return startSession(tx, user);
  });
};

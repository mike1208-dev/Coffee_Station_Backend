import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { env } from "../../config/env.js";
import { Role } from "../../generated/prisma/enums.js";

export const ACCESS_TOKEN_MINUTES = 15;
export const REFRESH_TOKEN_DAYS = 7;

const ALGORITHM = "HS256";
const secretKey = new TextEncoder().encode(env.JWT_SECRET);

export interface AuthUser {
  id: string;
  role: Role;
}

// What a valid access token must hold, besides iat and exp.
const AccessPayloadSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(Role),
});

// A short-lived JWT that holds only the user id (sub) and role.
export const createAccessToken = (user: AuthUser): Promise<string> =>
  new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_MINUTES}m`)
    .sign(secretKey);

// The user from a valid access token, or null if it is missing, changed,
// expired or signed another way. Only HS256 is accepted.
export const verifyAccessToken = async (
  token: string,
): Promise<AuthUser | null> => {
  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: [ALGORITHM],
    });
    const parsed = AccessPayloadSchema.safeParse(payload);
    return parsed.success
      ? { id: parsed.data.sub, role: parsed.data.role }
      : null;
  } catch {
    return null;
  }
};

// A long random value. Only its hash is saved in the database.
export const createRefreshToken = (): string =>
  randomBytes(32).toString("base64url");

export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

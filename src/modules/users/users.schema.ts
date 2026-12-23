import { z } from "zod";
import { oneLineText, PHONE_MAX_LENGTH } from "../../common/text.js";

// The frontend's formLimits.ts uses the same limits.
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
export const PASSWORD_MIN_LENGTH = 4;
export const PASSWORD_MAX_LENGTH = 128;

// Any visible keyboard character ("!" to "~"): letters, numbers and symbols.
// No spaces, control characters or non-English letters (some look the same as English ones).
const VISIBLE_ASCII = /^[!-~]+$/;

// Saved trimmed and lowercased, so "Nick" and "nick" are the same user.
export const usernameSchema = z
  .string({ error: "Username is required" })
  .trim()
  .toLowerCase()
  .min(
    USERNAME_MIN_LENGTH,
    `Username must be at least ${USERNAME_MIN_LENGTH} characters`,
  )
  .max(
    USERNAME_MAX_LENGTH,
    `Username must be at most ${USERNAME_MAX_LENGTH} characters`,
  )
  .regex(
    VISIBLE_ASCII,
    "Username can only use English letters, numbers and symbols, with no spaces",
  );

// Not trimmed: a space can be part of a password.
export const passwordSchema = z
  .string({ error: "Password is required" })
  .min(
    PASSWORD_MIN_LENGTH,
    `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  )
  .max(
    PASSWORD_MAX_LENGTH,
    `Password must be at most ${PASSWORD_MAX_LENGTH} characters`,
  );

// Used by the create-user script and by register. Strict, so a `role` field is rejected.
export const createUserSchema = z
  .object({
    username: usernameSchema,
    phone: oneLineText("Phone number", PHONE_MAX_LENGTH),
    password: passwordSchema,
  })
  .strict();

export type CreateUserInput = z.infer<typeof createUserSchema>;

// PATCH /api/users/me: only the phone can be changed here.
export const updateProfileSchema = z
  .object({ phone: oneLineText("Phone number", PHONE_MAX_LENGTH) })
  .strict();

// DELETE /api/users/me: the current password, checked before deleting.
export const deleteAccountSchema = z
  .object({
    password: z
      .string({ error: "Password is required" })
      .min(1, "Password is required")
      .max(PASSWORD_MAX_LENGTH, "Password is wrong"),
  })
  .strict();

// PATCH /api/users/me/password. The new password follows the register rules.
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: "Current password is required" })
      .min(1, "Current password is required")
      .max(PASSWORD_MAX_LENGTH, "Current password is wrong"),
    newPassword: passwordSchema,
  })
  .strict();

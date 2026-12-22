import { z } from "zod";
import {
  PASSWORD_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
} from "../users/users.schema.js";

// Login only checks that both are there and not too long. The full rules are
// checked when the user is created; a wrong value just gives "Wrong username or password".
export const loginSchema = z
  .object({
    username: z
      .string({ error: "Username is required" })
      .trim()
      .toLowerCase()
      .min(1, "Username is required")
      .max(USERNAME_MAX_LENGTH, "Wrong username or password"),
    // Not trimmed: a space can be part of a password.
    password: z
      .string({ error: "Password is required" })
      .min(1, "Password is required")
      .max(PASSWORD_MAX_LENGTH, "Wrong username or password"),
  })
  .strict();

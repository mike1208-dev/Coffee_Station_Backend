import { z } from "zod";

// Control characters (codes 0-31 and 127-159), for example NUL.
// PostgreSQL cannot save NUL, and no name, phone or note needs them.
const CONTROL_CHAR = /\p{Cc}/u;
const NEW_LINE = /\r?\n/g;
const MESSAGE = "Must not contain control characters";

// Required one-line text, such as a name or a phone number.
export const oneLineText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !CONTROL_CHAR.test(value), MESSAGE);

// Text that may have several lines, such as a note. New lines are allowed.
export const multiLineText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(
      (value) => !CONTROL_CHAR.test(value.replace(NEW_LINE, "")),
      MESSAGE,
    );

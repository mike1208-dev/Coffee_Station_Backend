import { z } from "zod";

// Control characters (codes 0-31 and 127-159), for example NUL.
// PostgreSQL cannot save NUL, and no name, phone or note needs them.
const CONTROL_CHAR = /\p{Cc}/u;
const NEW_LINE = /\r?\n/g;

// Required one-line text, such as a name or a phone number.
// `label` names the field in the error messages, for example "Phone number".
export const oneLineText = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or less`)
    .refine(
      (value) => !CONTROL_CHAR.test(value),
      `${label} must not contain control characters`,
    );

// Text that may have several lines, such as a note. New lines are allowed.
export const multiLineText = (label: string, max: number) =>
  z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, `${label} must be ${max} characters or less`)
    .refine(
      (value) => !CONTROL_CHAR.test(value.replace(NEW_LINE, "")),
      `${label} must not contain control characters`,
    );

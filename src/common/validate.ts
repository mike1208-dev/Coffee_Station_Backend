import type { z } from "zod";
import { BadRequestError } from "./app-error.js";

export function validate<T extends z.ZodType>(
  schema: T,
  data: unknown,
): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const [issue] = result.error.issues;
    // Zod always gives at least one issue, but TypeScript cannot know that.
    if (!issue) throw new BadRequestError("Invalid request");
    const field = issue.path.join(".");
    throw new BadRequestError(
      field ? `${field}: ${issue.message}` : issue.message,
    );
  }
  return result.data;
}

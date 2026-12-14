import type { z } from "zod";
import { BadRequestError } from "./app-error.js";

// Plain messages for the cases a schema does not word itself.
// Messages written in a schema always win over these.
const fallbackMessage = (issue: z.core.$ZodRawIssue): string => {
  const field = issue.path?.join(".") ?? "";
  if (issue.code === "unrecognized_keys") {
    const keys = issue.keys.map((key) => (field ? `${field}.${key}` : key));
    return `Unknown field: ${keys.join(", ")}`;
  }
  if (!field) {
    return issue.code === "invalid_type" && issue.expected === "object"
      ? "Request body must be a JSON object"
      : "Invalid request";
  }
  return `Invalid value: ${field}`;
};

export function validate<T extends z.ZodType>(
  schema: T,
  data: unknown,
): z.infer<T> {
  const result = schema.safeParse(data, { error: fallbackMessage });
  if (!result.success) {
    const [issue] = result.error.issues;
    // Zod always gives at least one issue, but TypeScript cannot know that.
    throw new BadRequestError(issue?.message ?? "Invalid request");
  }
  return result.data;
}

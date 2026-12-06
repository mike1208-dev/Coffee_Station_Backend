import { z } from "zod";
import { Category } from "../../generated/prisma/enums.js";

// The optional ?category= filter. It keeps the error message clients already get.
export const categoryQuerySchema = z
  .enum(Category, {
    error: (issue) => `Invalid category: ${String(issue.input)}`,
  })
  .optional();

import { z } from "zod";
import { Category } from "../../generated/prisma/enums.js";

// Built from the enum, so the message stays right if a category is added.
const categories = Object.values(Category);
const CATEGORY_MESSAGE = `Category must be ${categories.slice(0, -1).join(", ")} or ${categories.at(-1)}`;

// The optional ?category= filter.
export const categoryQuerySchema = z
  .enum(Category, { error: CATEGORY_MESSAGE })
  .optional();

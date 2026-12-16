import { z } from "zod";
import { Category } from "../../generated/prisma/enums.js";

// Tech lead rule: every list endpoint has a maximum page size.
export const MAX_PAGE_SIZE = 100;
// Keeps the skip size reasonable (10,000 pages of 100 = 1,000,000 products).
const MAX_PAGE = 10_000;

// Built from the enum, so the message stays right if a category is added.
const categories = Object.values(Category);
const CATEGORY_MESSAGE = `Category must be ${categories.slice(0, -1).join(", ")} or ${categories.at(-1)}`;
const LIMIT_MESSAGE = `Limit must be a whole number from 1 to ${MAX_PAGE_SIZE}`;
const PAGE_MESSAGE = `Page must be a whole number from 1 to ${MAX_PAGE}`;

// Query values are text. Only digits are accepted, so "1.5", "1e2" and " 5" are rejected.
const wholeNumber = (max: number, message: string) =>
  z
    .string({ error: message })
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().min(1, message).max(max, message));

// GET /api/products?category=&limit=&page=
export const productsQuerySchema = z.object({
  category: z.enum(Category, { error: CATEGORY_MESSAGE }).optional(),
  limit: wholeNumber(MAX_PAGE_SIZE, LIMIT_MESSAGE).default(MAX_PAGE_SIZE),
  page: wholeNumber(MAX_PAGE, PAGE_MESSAGE).default(1),
});

export type ProductsQuery = z.infer<typeof productsQuerySchema>;

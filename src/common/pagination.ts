import { z } from "zod";

// Tech lead rule: every list endpoint has a maximum page size.
export const MAX_PAGE_SIZE = 100;
// Keeps the skip size reasonable (10,000 pages of 100 = 1,000,000 rows).
const MAX_PAGE = 10_000;

const LIMIT_MESSAGE = `Limit must be a whole number from 1 to ${MAX_PAGE_SIZE}`;
const PAGE_MESSAGE = `Page must be a whole number from 1 to ${MAX_PAGE}`;

// Query values are text. Only digits are accepted, so "1.5", "1e2" and " 5" are rejected.
const wholeNumber = (max: number, message: string) =>
  z
    .string({ error: message })
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().min(1, message).max(max, message));

// `?limit=&page=` for a list endpoint. Spread into its query schema.
export const paginationFields = {
  limit: wholeNumber(MAX_PAGE_SIZE, LIMIT_MESSAGE).default(MAX_PAGE_SIZE),
  page: wholeNumber(MAX_PAGE, PAGE_MESSAGE).default(1),
};

// Turns limit and page into Prisma's take and skip.
export const toTakeSkip = ({
  limit,
  page,
}: {
  limit: number;
  page: number;
}) => ({
  take: limit,
  skip: (page - 1) * limit,
});

import { prisma } from "../../config/prisma.js";
import type { Category } from "../../generated/prisma/enums.js";

export const listProducts = (category?: Category) =>
  prisma.product.findMany({
    where: category ? { category } : undefined,
    // Category order follows the Menu tabs (see the reorder_category_enum migration).
    // id breaks ties, so the order is always the same.
    orderBy: [{ category: "asc" }, { name: "asc" }, { id: "asc" }],
  });

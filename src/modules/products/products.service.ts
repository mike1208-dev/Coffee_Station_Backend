import { toTakeSkip } from "../../common/pagination.js";
import { prisma } from "../../config/prisma.js";
import type { ProductsQuery } from "./products.schema.js";

export const listProducts = ({ category, limit, page }: ProductsQuery) =>
  prisma.product.findMany({
    where: category ? { category } : undefined,
    // Category order follows the Menu tabs (see the reorder_category_enum migration).
    // id breaks ties, so the order is always the same and pages never overlap.
    orderBy: [{ category: "asc" }, { name: "asc" }, { id: "asc" }],
    ...toTakeSkip({ limit, page }),
  });

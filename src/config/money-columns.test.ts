import { describe, expect, it } from "vitest";
import { prisma } from "./prisma.js";

describe("money columns", () => {
  it("store prices with two decimal places", async () => {
    const columns = await prisma.$queryRaw<
      {
        column_name: string;
        numeric_precision: number;
        numeric_scale: number;
      }[]
    >`SELECT column_name, numeric_precision, numeric_scale
      FROM information_schema.columns
      WHERE table_name IN ('Product', 'Order', 'OrderItem')
        AND column_name IN ('price', 'totalPrice', 'unitPrice')
      ORDER BY column_name`;

    expect(columns).toEqual([
      { column_name: "price", numeric_precision: 10, numeric_scale: 2 },
      { column_name: "totalPrice", numeric_precision: 10, numeric_scale: 2 },
      { column_name: "unitPrice", numeric_precision: 10, numeric_scale: 2 },
    ]);
  });
});

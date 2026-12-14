import { z } from "zod";
import { oneLineText } from "../../common/text.js";

export const createOrderSchema = z
  .object({
    customerName: oneLineText(100),
    phone: oneLineText(30),
    items: z
      .array(
        z
          .object({
            // Product ids are cuids. This also rejects control characters such as NUL.
            productId: z.cuid(),
            quantity: z.int().positive().max(20),
          })
          .strict(),
      )
      .min(1)
      .refine(
        (items) =>
          new Set(items.map((item) => item.productId)).size === items.length,
        "Each product can appear only once",
      ),
  })
  .strict();

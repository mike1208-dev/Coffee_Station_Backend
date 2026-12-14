import { z } from "zod";
import { oneLineText } from "../../common/text.js";

const QUANTITY_MESSAGE = "Quantity must be a whole number from 1 to 20";
const ITEMS_MESSAGE = "Add at least one item to the order";

export const createOrderSchema = z
  .object({
    customerName: oneLineText("Name", 100),
    phone: oneLineText("Phone number", 30),
    items: z
      .array(
        z
          .object({
            // Product ids are cuids. This also rejects control characters such as NUL.
            productId: z.cuid({ error: "Each item needs a valid product id" }),
            quantity: z
              .int({ error: QUANTITY_MESSAGE })
              .positive(QUANTITY_MESSAGE)
              .max(20, QUANTITY_MESSAGE),
          })
          .strict(),
        { error: ITEMS_MESSAGE },
      )
      .min(1, ITEMS_MESSAGE)
      .refine(
        (items) =>
          new Set(items.map((item) => item.productId)).size === items.length,
        "Each product can appear only once",
      ),
  })
  .strict();

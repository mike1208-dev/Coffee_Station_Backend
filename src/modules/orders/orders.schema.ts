import { z } from "zod";
import {
  NAME_MAX_LENGTH,
  oneLineText,
  PHONE_MAX_LENGTH,
} from "../../common/text.js";

const MAX_ORDER_QUANTITY = 20;
const QUANTITY_MESSAGE = `Quantity must be a whole number from 1 to ${MAX_ORDER_QUANTITY}`;
const ITEMS_MESSAGE = "Add at least one item to the order";

export const createOrderSchema = z
  .object({
    customerName: oneLineText("Name", NAME_MAX_LENGTH),
    phone: oneLineText("Phone number", PHONE_MAX_LENGTH),
    items: z
      .array(
        z
          .object({
            // Product ids are cuids. This also rejects control characters such as NUL.
            productId: z.cuid({ error: "Each item needs a valid product id" }),
            quantity: z
              .int({ error: QUANTITY_MESSAGE })
              .positive(QUANTITY_MESSAGE)
              .max(MAX_ORDER_QUANTITY, QUANTITY_MESSAGE),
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

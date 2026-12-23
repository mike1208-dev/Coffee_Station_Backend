import type { Prisma } from "../../generated/prisma/client.js";

type OrderWithItems = Prisma.OrderGetPayload<{ include: { items: true } }>;

// Prices are Decimals in the database; the answer sends them as numbers.
export const toOrderResponse = (order: OrderWithItems) => ({
  ...order,
  totalPrice: order.totalPrice.toNumber(),
  items: order.items.map((item) => ({
    ...item,
    unitPrice: item.unitPrice.toNumber(),
  })),
});

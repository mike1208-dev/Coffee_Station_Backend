import { BadRequestError } from "../../common/app-error.js";
import { prisma } from "../../config/prisma.js";
import { Prisma } from "../../generated/prisma/client.js";
import { generateOrderNumber } from "./order-number.js";

interface CreateOrderInput {
  customerName: string;
  phone: string;
  items: { productId: string; quantity: number }[];
}

const MAX_ORDER_NUMBER_ATTEMPTS = 3;

function isDuplicateOrderNumber(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray(error.meta?.target) &&
    error.meta.target.includes("orderNumber")
  );
}

export async function createOrder(input: CreateOrderInput) {
  const productIds = input.items.map((item) => item.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
  });

  const orderItemsData = input.items.map((item) => {
    const matchedProduct = products.find(({ id }) => id === item.productId);
    if (!matchedProduct) {
      throw new BadRequestError(`Unknown product: ${item.productId}`);
    }
    return {
      productId: matchedProduct.id,
      productName: matchedProduct.name,
      unitPrice: matchedProduct.price,
      quantity: item.quantity,
    };
  });

  const totalPrice = orderItemsData
    .map((item) => item.unitPrice.times(item.quantity))
    .reduce((sum, lineTotal) => sum.plus(lineTotal));

  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          customerName: input.customerName,
          phone: input.phone,
          totalPrice,
          items: { create: orderItemsData },
        },
        include: { items: true },
      });
    } catch (error) {
      if (
        !isDuplicateOrderNumber(error) ||
        attempt >= MAX_ORDER_NUMBER_ATTEMPTS
      ) {
        throw error;
      }
    }
  }
}

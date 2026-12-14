import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../../app.js";
import { prisma } from "../../config/prisma.js";
import * as orderNumber from "./order-number.js";

const createdOrderIds: string[] = [];

afterEach(async () => {
  await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
  createdOrderIds.length = 0;
  vi.restoreAllMocks();
});

async function validBody() {
  const product = await prisma.product.findFirstOrThrow();
  return {
    customerName: "Jane Doe",
    phone: "555-1234",
    items: [{ productId: product.id, quantity: 1 }],
  };
}

async function postOrder(body: unknown) {
  const res = await request(app)
    .post("/api/orders")
    .send(body as object);
  if (res.status === 201) createdOrderIds.push(res.body.id);
  return res;
}

describe("POST /api/orders", () => {
  it("creates an order using the real database price, not a client price", async () => {
    const product = await prisma.product.findFirstOrThrow();

    const res = await postOrder({
      customerName: "Jane Doe",
      phone: "555-1234",
      items: [{ productId: product.id, quantity: 2 }],
    });

    expect(res.status).toBe(201);
    expect(res.body.customerName).toBe("Jane Doe");
    expect(res.body.phone).toBe("555-1234");
    expect(typeof res.body.totalPrice).toBe("number");
    expect(res.body.totalPrice).toBeCloseTo(product.price.toNumber() * 2);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].productId).toBe(product.id);
    expect(res.body.items[0].unitPrice).toBe(product.price.toNumber());
  });

  it("adds up several items and copies the product names", async () => {
    const products = await prisma.product.findMany({ take: 2 });
    const a = products[0]!;
    const b = products[1]!;

    const res = await postOrder({
      customerName: "Jane Doe",
      phone: "555-1234",
      items: [
        { productId: a.id, quantity: 2 },
        { productId: b.id, quantity: 20 },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body.totalPrice).toBeCloseTo(
      a.price.toNumber() * 2 + b.price.toNumber() * 20,
    );
    expect(
      res.body.items.map((i: { productName: string }) => i.productName),
    ).toEqual([a.name, b.name]);
  });

  it.each([
    ["customerName is missing", { customerName: undefined }],
    ["customerName is empty", { customerName: "" }],
    ["phone is missing", { phone: undefined }],
    ["phone is empty", { phone: "" }],
    ["items is missing", { items: undefined }],
    ["items is empty", { items: [] }],
    ["an unknown field is sent", { discountCode: "SAVE10" }],
    ["customerName is only spaces", { customerName: "   " }],
    ["customerName is too long", { customerName: "x".repeat(101) }],
    ["phone is only spaces", { phone: "   " }],
    ["phone is too long", { phone: "1".repeat(31) }],
    ["customerName has a control character", { customerName: "Jane\u0000Doe" }],
    ["phone has a control character", { phone: "555\u0000-0100" }],
  ])("returns 400 when %s", async (_name, change) => {
    const res = await postOrder({ ...(await validBody()), ...change });

    expect(res.status).toBe(400);
  });

  it("accepts accents and emoji in the name", async () => {
    const res = await postOrder({
      ...(await validBody()),
      customerName: "Zoë Müller ☕",
    });

    expect(res.status).toBe(201);
    expect(res.body.customerName).toBe("Zoë Müller ☕");
  });

  it.each([
    ["quantity is 0", { quantity: 0 }],
    ["quantity is 1.5", { quantity: 1.5 }],
    ["quantity is above 20", { quantity: 21 }],
    ["a price is sent", { unitPrice: 0.01 }],
    ["productId has a control character", { productId: "c\u0000abcdef" }],
    ["productId is not an id", { productId: "not an id" }],
  ])("returns 400 when an item's %s", async (_name, change) => {
    const body = await validBody();

    const res = await postOrder({
      ...body,
      items: [{ ...body.items[0], ...change }],
    });

    expect(res.status).toBe(400);
  });

  it("returns 400 when the same product is listed twice", async () => {
    const body = await validBody();

    const res = await postOrder({
      ...body,
      items: [...body.items, ...body.items],
    });

    expect(res.status).toBe(400);
  });

  it("gives orders placed at the same time different order numbers", async () => {
    const body = await validBody();

    const results = await Promise.all(
      Array.from({ length: 20 }, () => postOrder(body)),
    );

    expect(results.map((res) => res.status)).toEqual(Array(20).fill(201));
  });

  it("retries with a new number when the generated one collides", async () => {
    const body = await validBody();
    const duplicateNumber = "ORD-DUPLIC8";

    const existing = await prisma.order.create({
      data: {
        orderNumber: duplicateNumber,
        customerName: "x",
        phone: "x",
        totalPrice: 0,
      },
    });
    createdOrderIds.push(existing.id);

    vi.spyOn(orderNumber, "generateOrderNumber")
      .mockReturnValueOnce(duplicateNumber)
      .mockReturnValueOnce("ORD-UNIQUE1");

    const res = await postOrder(body);

    expect(res.status).toBe(201);
    expect(res.body.orderNumber).toBe("ORD-UNIQUE1");
  });

  it("returns 400 for an unknown product and saves nothing", async () => {
    const body = await validBody();
    const where = { customerName: body.customerName, phone: body.phone };
    const before = await prisma.order.count({ where });

    const res = await postOrder({
      ...body,
      items: [
        ...body.items,
        { productId: "cnotarealproduct000000000", quantity: 1 },
      ],
    });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe(
      "Unknown product: cnotarealproduct000000000",
    );
    expect(await prisma.order.count({ where })).toBe(before);
  });
});

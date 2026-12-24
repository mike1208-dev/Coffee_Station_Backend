import { randomUUID } from "node:crypto";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { app } from "../../app.js";
import { prisma } from "../../config/prisma.js";
import { Role } from "../../generated/prisma/enums.js";
import { createAccessToken } from "../auth/tokens.js";
import * as customerDetails from "../users/customer-details.js";
import * as orderNumber from "./order-number.js";

const createdOrderIds: string[] = [];
// The logged-in customer every order is placed by.
let customer: { id: string; username: string; phone: string };
let cookie: string;

beforeAll(async () => {
  customer = await prisma.user.create({
    data: {
      username: `order-${randomUUID().slice(0, 8)}`,
      phone: "555-1234",
      passwordHash: "not used: the tests make the access token directly",
      role: Role.Customer,
    },
  });
  cookie = `access_token=${await createAccessToken({ id: customer.id, role: Role.Customer })}`;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: customer.id } });
});
// Zod's own wording, which users should never see.
const ZOD_WORDING = /expected|Invalid input|Too (big|small)|>=|<=/;

afterEach(async () => {
  await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
  createdOrderIds.length = 0;
  vi.restoreAllMocks();
});

async function validBody() {
  const product = await prisma.product.findFirstOrThrow();
  return { items: [{ productId: product.id, quantity: 1 }] };
}

async function postOrder(body: unknown, withCookie = cookie) {
  const res = await request(app)
    .post("/api/orders")
    .set("Cookie", withCookie)
    .send(body as object);
  if (res.status === 201) createdOrderIds.push(res.body.id);
  return res;
}

describe("POST /api/orders", () => {
  it("creates an order using the real database price, not a client price", async () => {
    const product = await prisma.product.findFirstOrThrow();

    const res = await postOrder({
      items: [{ productId: product.id, quantity: 2 }],
    });

    expect(res.status).toBe(201);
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
    ["items is missing", { items: undefined }],
    ["items is empty", { items: [] }],
    ["an unknown field is sent", { discountCode: "SAVE10" }],
    ["a userId is sent", { userId: "someone-else" }],
  ])("returns 400 when %s", async (_name, change) => {
    const res = await postOrder({ ...(await validBody()), ...change });

    expect(res.status).toBe(400);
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

  it.each([
    [
      "a name is still sent",
      { customerName: "Jane Doe" },
      "Unknown field: customerName",
    ],
    ["a phone is still sent", { phone: "555-0000" }, "Unknown field: phone"],
    ["items is empty", { items: [] }, "Add at least one item to the order"],
    [
      "an unknown field is sent",
      { discountCode: "SAVE10" },
      "Unknown field: discountCode",
    ],
    [
      "a product id is not an id",
      { items: [{ productId: "not an id", quantity: 1 }] },
      "Each item needs a valid product id",
    ],
  ])("explains in plain words when %s", async (_name, change, message) => {
    const res = await postOrder({ ...(await validBody()), ...change });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { message } });
  });

  it("explains a wrong quantity in plain words", async () => {
    const body = await validBody();

    const res = await postOrder({
      ...body,
      items: [{ ...body.items[0], quantity: 21 }],
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { message: "Quantity must be a whole number from 1 to 20" },
    });
  });

  it("explains a missing body in plain words", async () => {
    const res = await request(app).post("/api/orders").set("Cookie", cookie);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { message: "Request body must be a JSON object" },
    });
  });

  it("never shows Zod wording in a message", async () => {
    const body = await validBody();
    const changes = [
      { items: undefined },
      { items: 5 },
      { items: [{ ...body.items[0], quantity: 1.5 }] },
      { items: [{ ...body.items[0], quantity: 0 }] },
      { items: [{ ...body.items[0], unitPrice: 0.01 }] },
    ];

    for (const change of changes) {
      const res = await postOrder({ ...body, ...change });

      expect(res.status).toBe(400);
      expect(res.body.error.message).not.toMatch(ZOD_WORDING);
    }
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
    const where = { userId: customer.id };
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

describe("POST /api/orders and the logged-in user", () => {
  it("gives 401 without login and saves nothing", async () => {
    const before = await prisma.order.count();

    const res = await request(app)
      .post("/api/orders")
      .send(await validBody());

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { message: "Please log in" } });
    expect(await prisma.order.count()).toBe(before);
  });

  it("saves the user's id, username (as the name) and phone", async () => {
    const res = await postOrder(await validBody());

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      customerName: customer.username,
      phone: customer.phone,
      userId: customer.id,
    });
    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(saved).toMatchObject({
      customerName: customer.username,
      phone: customer.phone,
      userId: customer.id,
    });
  });

  it("keeps the old phone on an order after the user changes theirs", async () => {
    const res = await postOrder(await validBody());
    await prisma.user.update({
      where: { id: customer.id },
      data: { phone: "555-9999" },
    });

    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(saved.phone).toBe("555-1234");
    await prisma.user.update({
      where: { id: customer.id },
      data: { phone: customer.phone },
    });
  });

  it("gives 401 when the account was deleted after login", async () => {
    const gone = await prisma.user.create({
      data: {
        username: `gone-${randomUUID().slice(0, 8)}`,
        phone: "555-0000",
        passwordHash: "x",
        role: Role.Customer,
      },
    });
    const goneCookie = `access_token=${await createAccessToken({ id: gone.id, role: Role.Customer })}`;
    await prisma.user.delete({ where: { id: gone.id } });

    const res = await postOrder(await validBody(), goneCookie);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { message: "Please log in" } });
  });

  it("gives 401 when the account is deleted while the order is saved", async () => {
    const gone = await prisma.user.create({
      data: {
        username: `gone-${randomUUID().slice(0, 8)}`,
        phone: "555-0000",
        passwordHash: "x",
        role: Role.Customer,
      },
    });
    const goneCookie = `access_token=${await createAccessToken({ id: gone.id, role: Role.Customer })}`;
    // The user is read first, then deleted before the order is saved.
    vi.spyOn(customerDetails, "getCustomerDetails").mockImplementationOnce(
      async () => {
        await prisma.user.delete({ where: { id: gone.id } });
        return { userId: gone.id, name: gone.username, phone: gone.phone };
      },
    );

    const res = await postOrder(await validBody(), goneCookie);

    expect(res.status).toBe(401);
    expect(
      await prisma.order.count({ where: { customerName: gone.username } }),
    ).toBe(0);
  });

  it("keeps the order when the account is deleted, without a user", async () => {
    const owner = await prisma.user.create({
      data: {
        username: `owner-${randomUUID().slice(0, 8)}`,
        phone: "555-0001",
        passwordHash: "x",
        role: Role.Customer,
      },
    });
    const ownerCookie = `access_token=${await createAccessToken({ id: owner.id, role: Role.Customer })}`;
    const res = await postOrder(await validBody(), ownerCookie);
    expect(res.status).toBe(201);

    await prisma.user.delete({ where: { id: owner.id } });

    const saved = await prisma.order.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(saved).toMatchObject({
      userId: null,
      customerName: owner.username,
      phone: "555-0001",
    });
  });
});

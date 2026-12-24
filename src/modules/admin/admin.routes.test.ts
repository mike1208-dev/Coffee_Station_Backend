import request from "supertest";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../app.js";
import { today } from "../../common/dates.js";
import { prisma } from "../../config/prisma.js";
import { BookingTime, Role } from "../../generated/prisma/enums.js";
import { createAccessToken } from "../auth/tokens.js";

// A day far away, so no other test has bookings on it.
const DAY = "2099-03-15";
const createdIds: string[] = [];
let adminCookie: string;
let customerCookie: string;

beforeAll(async () => {
  adminCookie = `access_token=${await createAccessToken({ id: "admin-1", role: Role.Admin })}`;
  customerCookie = `access_token=${await createAccessToken({ id: "customer-1", role: Role.Customer })}`;
});

afterEach(async () => {
  await prisma.booking.deleteMany({ where: { id: { in: createdIds } } });
  await prisma.order.deleteMany({ where: { id: { in: createdIds } } });
  createdIds.length = 0;
});

const addBooking = async (name: string, date: string, time: BookingTime) => {
  const booking = await prisma.booking.create({
    data: {
      name,
      phone: "555-0101",
      date: new Date(date),
      time,
      guestCount: 2,
    },
  });
  createdIds.push(booking.id);
  return booking;
};

const getBookings = (query: string, cookie = adminCookie) =>
  request(app).get(`/api/admin/bookings${query}`).set("Cookie", cookie);

describe("GET /api/admin/bookings", () => {
  it("gives 401 without login", async () => {
    const res = await request(app).get(`/api/admin/bookings?date=${DAY}`);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { message: "Please log in" } });
  });

  it("gives 403 for a Customer", async () => {
    const res = await getBookings(`?date=${DAY}`, customerCookie);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: { message: "You are not allowed to do this" },
    });
  });

  it("protects every path under /api/admin", async () => {
    const res = await request(app).get("/api/admin/anything");
    expect(res.status).toBe(401);
  });

  it("gives the admin only that day's bookings, sorted by time", async () => {
    await addBooking("Evening guest", DAY, BookingTime.Evening);
    await addBooking("Morning guest", DAY, BookingTime.Morning);
    await addBooking("Afternoon guest", DAY, BookingTime.Afternoon);
    await addBooking("Late morning guest", DAY, BookingTime.Morning);
    await addBooking("Next day guest", "2099-03-16", BookingTime.Morning);

    const res = await getBookings(`?date=${DAY}`);
    expect(res.status).toBe(200);
    expect(res.body.map((b: { name: string }) => b.name)).toEqual([
      "Morning guest",
      "Late morning guest",
      "Afternoon guest",
      "Evening guest",
    ]);
    expect(res.body[0]).toMatchObject({
      phone: "555-0101",
      date: `${DAY}T00:00:00.000Z`,
      time: "Morning",
      guestCount: 2,
    });
  });

  it("uses today when the date is left out", async () => {
    const booking = await addBooking(
      "Today guest",
      today(),
      BookingTime.Morning,
    );

    const res = await getBookings("");
    expect(res.status).toBe(200);
    expect(res.body.map((b: { id: string }) => b.id)).toContain(booking.id);
  });

  it("gives pages of at most `limit` bookings", async () => {
    for (const name of ["A", "B", "C"]) {
      await addBooking(name, DAY, BookingTime.Morning);
    }

    const names = async (query: string) =>
      (await getBookings(`?date=${DAY}&${query}`)).body.map(
        (b: { name: string }) => b.name,
      );
    expect(await names("limit=2&page=1")).toEqual(["A", "B"]);
    expect(await names("limit=2&page=2")).toEqual(["C"]);
    expect(await names("limit=2&page=3")).toEqual([]);
  });

  it.each([
    ["not a date", "?date=tomorrow"],
    ["an impossible date", "?date=2099-02-30"],
    ["a date the database cannot store", "?date=0000-01-01"],
    ["a date with a time", "?date=2099-03-15T10:00"],
    ["two dates", `?date=${DAY}&date=${DAY}`],
    ["a limit over 100", `?date=${DAY}&limit=101`],
    ["page 0", `?date=${DAY}&page=0`],
  ])("gives 400 for %s", async (_name, query) => {
    const res = await getBookings(query);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBeTruthy();
  });

  it("accepts the first day the database can store", async () => {
    const res = await getBookings("?date=0001-01-01");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

// An order with one item, made at a set local time.
const addOrder = async (customerName: string, createdAt: Date) => {
  const product = await prisma.product.findFirstOrThrow();
  const order = await prisma.order.create({
    data: {
      orderNumber: `TEST-${createdIds.length}-${Date.now()}`,
      customerName,
      phone: "555-0101",
      totalPrice: "7.50",
      createdAt,
      items: {
        create: {
          productId: product.id,
          productName: product.name,
          unitPrice: "3.75",
          quantity: 2,
        },
      },
    },
  });
  createdIds.push(order.id);
  return order;
};

const getOrders = (query: string, cookie = adminCookie) =>
  request(app).get(`/api/admin/orders${query}`).set("Cookie", cookie);

const namesOf = (res: request.Response) =>
  res.body.map((o: { customerName: string }) => o.customerName);

describe("GET /api/admin/orders", () => {
  it("gives 401 without login", async () => {
    const res = await request(app).get("/api/admin/orders");
    expect(res.status).toBe(401);
  });

  it("gives 403 for a Customer", async () => {
    const res = await getOrders("", customerCookie);
    expect(res.status).toBe(403);
  });

  it("gives all orders newest first, with their items", async () => {
    await addOrder("Old", new Date(2098, 0, 1, 9, 0));
    await addOrder("Newest", new Date(2099, 4, 2, 9, 0));
    await addOrder("Middle", new Date(2099, 4, 1, 9, 0));

    const res = await getOrders("");
    expect(res.status).toBe(200);
    expect(namesOf(res).slice(0, 3)).toEqual(["Newest", "Middle", "Old"]);

    const [newest] = res.body;
    expect(newest).toMatchObject({
      orderNumber: expect.any(String),
      status: "Pending",
      totalPrice: 7.5,
      customerName: "Newest",
      phone: "555-0101",
      createdAt: new Date(2099, 4, 2, 9, 0).toISOString(),
    });
    expect(newest.items).toEqual([
      expect.objectContaining({ unitPrice: 3.75, quantity: 2 }),
    ]);
  });

  it("gives only the orders of one day with `date`", async () => {
    await addOrder("Day before", new Date(2099, 4, 1, 23, 59, 59));
    await addOrder("Start of day", new Date(2099, 4, 2, 0, 0, 0));
    await addOrder("End of day", new Date(2099, 4, 2, 23, 59, 59));
    await addOrder("Day after", new Date(2099, 4, 3, 0, 0, 0));

    const res = await getOrders("?date=2099-05-02");
    expect(res.status).toBe(200);
    expect(namesOf(res)).toEqual(["End of day", "Start of day"]);
  });

  it("finds an order of the years 0-99 (not read as 19xx)", async () => {
    const created = new Date(2000, 5, 15, 10, 0);
    created.setFullYear(50);
    await addOrder("Year 50", created);

    const res = await getOrders("?date=0050-06-15");
    expect(res.status).toBe(200);
    expect(namesOf(res)).toEqual(["Year 50"]);
  });

  // The day starts at the admin's midnight: 2099-05-02 00:00 is 05-01 15:00 UTC
  // in Tokyo (-540) and 05-02 08:00 UTC in Los Angeles (480, summer time is 420
  // but the browser sends what it has on that day).
  it.each([
    ["Tokyo", "-540", "2099-05-01T15:00:00.000Z"],
    ["Los Angeles", "480", "2099-05-02T08:00:00.000Z"],
  ])(
    "with `offset` gives the orders of the admin's day (%s)",
    async (_zone, offset, midnight) => {
      const at = (ms: number) => new Date(new Date(midnight).getTime() + ms);
      const DAY_MS = 24 * 60 * 60 * 1000;
      await addOrder("Day before", at(-1000));
      await addOrder("Start of day", at(0));
      await addOrder("End of day", at(DAY_MS - 1000));
      await addOrder("Day after", at(DAY_MS));

      const res = await getOrders(`?date=2099-05-02&offset=${offset}`);
      expect(res.status).toBe(200);
      expect(namesOf(res)).toEqual(["End of day", "Start of day"]);
    },
  );

  // Los Angeles on a summer time change day: the browser sends the time zone at
  // midnight (`offset`) and at the next midnight (`endOffset`).
  it.each([
    // Back to winter time: 2099-11-01 is 25 hours, 07:00Z to 08:00Z the next day.
    ["25", "420", "480", "2099-11-01T07:00:00.000Z", 25],
    // Into summer time: 2099-03-08 is 23 hours, 08:00Z to 07:00Z the next day.
    ["23", "480", "420", "2099-03-08T08:00:00.000Z", 23],
  ])(
    "with `endOffset` gives a %s-hour day on a summer time change",
    async (_hours, offset, endOffset, midnight, hours) => {
      const at = (ms: number) => new Date(new Date(midnight).getTime() + ms);
      const HOUR_MS = 60 * 60 * 1000;
      await addOrder("Day before", at(-1000));
      await addOrder("Start of day", at(0));
      await addOrder("End of day", at(hours * HOUR_MS - 1000));
      await addOrder("Day after", at(hours * HOUR_MS));

      const day = midnight.slice(0, 10);
      const res = await getOrders(
        `?date=${day}&offset=${offset}&endOffset=${endOffset}`,
      );
      expect(res.status).toBe(200);
      expect(namesOf(res)).toEqual(["End of day", "Start of day"]);
    },
  );

  it("without `endOffset` the day is 24 hours", async () => {
    await addOrder("25th hour", new Date("2099-11-02T07:30:00.000Z"));

    const res = await getOrders("?date=2099-11-01&offset=420");
    expect(res.status).toBe(200);
    expect(namesOf(res)).toEqual([]);
  });

  // Before about 1850 the browser uses the old local time (Manila 956, Metlakatla -914).
  it.each(["956", "-914", "1440", "-1440"])(
    "accepts the old-time offset %s",
    async (offset) => {
      const res = await getOrders(
        `?date=1800-06-01&offset=${offset}&endOffset=${offset}`,
      );
      expect(res.status).toBe(200);
    },
  );

  it("with `offset` finds an order of the years 0-99", async () => {
    const created = new Date(Date.UTC(2000, 5, 15, 3, 0));
    created.setUTCFullYear(50);
    await addOrder("Year 50", created);

    const res = await getOrders("?date=0050-06-15&offset=-540");
    expect(res.status).toBe(200);
    expect(namesOf(res)).toEqual(["Year 50"]);
  });

  it("with `offset` still answers for the first day the database can store", async () => {
    const res = await getOrders("?date=0001-01-01&offset=-840");
    expect(res.status).toBe(200);
  });

  it("ignores `offset` without `date`", async () => {
    await addOrder("Any day", new Date(2099, 4, 2, 9, 0));

    const res = await getOrders("?offset=-540");
    expect(res.status).toBe(200);
    expect(namesOf(res)).toContain("Any day");
  });

  it("gives pages of at most `limit` orders", async () => {
    for (const [i, name] of ["C", "B", "A"].entries()) {
      await addOrder(name, new Date(2099, 4, 2, 9, i));
    }

    const page = async (query: string) =>
      namesOf(await getOrders(`?date=2099-05-02&${query}`));
    expect(await page("limit=2&page=1")).toEqual(["A", "B"]);
    expect(await page("limit=2&page=2")).toEqual(["C"]);
    expect(await page("limit=2&page=3")).toEqual([]);
  });

  it.each([
    ["a bad date", "?date=2099-02-30"],
    ["year 0000", "?date=0000-01-01"],
    ["page 0", "?page=0"],
    ["a page that is not a number", "?page=two"],
    ["a limit over 100", "?limit=101"],
    ["an offset that is not whole", "?date=2099-05-02&offset=1.5"],
    ["an offset that is not a number", "?date=2099-05-02&offset=abc"],
    ["an offset written with e", "?date=2099-05-02&offset=1e2"],
    ["an offset over 1440", "?date=2099-05-02&offset=1441"],
    ["an offset under -1440", "?date=2099-05-02&offset=-1441"],
    ["two offsets", "?date=2099-05-02&offset=60&offset=120"],
    [
      "an end offset that is not whole",
      "?date=2099-05-02&offset=0&endOffset=1.5",
    ],
    ["an end offset over 1440", "?date=2099-05-02&offset=0&endOffset=1441"],
    ["two end offsets", "?date=2099-05-02&offset=0&endOffset=1&endOffset=2"],
  ])("gives 400 for %s", async (_name, query) => {
    const res = await getOrders(query);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBeTruthy();
  });

  it.each(["0001-01-01", "9999-12-31"])(
    "accepts the edge date %s",
    async (date) => {
      const res = await getOrders(`?date=${date}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    },
  );
});

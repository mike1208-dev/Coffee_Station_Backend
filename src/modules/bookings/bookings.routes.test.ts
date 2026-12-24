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

const createdBookingIds: string[] = [];
// The logged-in customer every booking is made by.
let customer: { id: string; username: string; phone: string };
let cookie: string;

// A customer with an access token, made directly (no login needed).
const makeCustomer = async (prefix: string, phone: string) => {
  const user = await prisma.user.create({
    data: {
      username: `${prefix}-${randomUUID().slice(0, 8)}`,
      phone,
      passwordHash: "not used: the tests make the access token directly",
      role: Role.Customer,
    },
  });
  const token = await createAccessToken({ id: user.id, role: Role.Customer });
  return { user, cookie: `access_token=${token}` };
};

beforeAll(async () => {
  ({ user: customer, cookie } = await makeCustomer("booking", "555-1234"));
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: customer.id } });
});
// Zod's own wording, which users should never see.
const ZOD_WORDING = /expected|Invalid input|Too (big|small)|>=|<=/;

afterEach(async () => {
  await prisma.booking.deleteMany({
    where: { id: { in: createdBookingIds } },
  });
  createdBookingIds.length = 0;
  vi.restoreAllMocks();
});

function futureDate(daysFromNow: number) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date.toISOString().slice(0, 10);
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    date: futureDate(10),
    time: "Morning",
    guestCount: 2,
    ...overrides,
  };
}

async function postBooking(body: unknown, withCookie = cookie) {
  const res = await request(app)
    .post("/api/bookings")
    .set("Cookie", withCookie)
    .send(body as object);
  if (res.status === 201) createdBookingIds.push(res.body.id);
  return res;
}

describe("POST /api/bookings", () => {
  it("creates a booking", async () => {
    const res = await postBooking(validBody());

    expect(res.status).toBe(201);
    expect(res.body.guestCount).toBe(2);
  });

  it("returns 400 for a past date", async () => {
    const res = await postBooking(validBody({ date: "2020-01-01" }));

    expect(res.status).toBe(400);
  });

  it("returns 400 when guestCount is over 10", async () => {
    const res = await postBooking(validBody({ guestCount: 11 }));

    expect(res.status).toBe(400);
  });

  it("returns 400 for an unknown field", async () => {
    const res = await postBooking({ ...validBody(), discountCode: "SAVE10" });

    expect(res.status).toBe(400);
  });

  it.each([
    ["date is not a real day", { date: "2099-02-30" }],
    ["date is not YYYY-MM-DD", { date: "March 10 2099" }],
    ["guestCount is 0", { guestCount: 0 }],
    ["guestCount is negative", { guestCount: -1 }],
    ["guestCount is not a whole number", { guestCount: 1.5 }],
    ["time is not a slot", { time: "Night" }],
    ["note is too long", { note: "x".repeat(501) }],
    ["a userId is sent", { userId: "someone-else" }],
    ["note has a control character", { note: "Window\u0000seat" }],
  ])("returns 400 when %s", async (_label, overrides) => {
    const res = await postBooking(validBody(overrides));

    expect(res.status).toBe(400);
  });

  it("explains a control character in the shared error shape", async () => {
    const res = await postBooking(validBody({ note: "Window\u0000seat" }));

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { message: "Note must not contain control characters" },
    });
  });

  it.each([
    ["a name is still sent", { name: "Jane Doe" }, "Unknown field: name"],
    ["a phone is still sent", { phone: "555-0000" }, "Unknown field: phone"],
    [
      "the date is not YYYY-MM-DD",
      { date: "March 10 2099" },
      "Date must be a valid date (YYYY-MM-DD)",
    ],
    ["the date is past", { date: "2020-01-01" }, "Date cannot be in the past"],
    [
      "the time is not a slot",
      { time: "Night" },
      "Time must be Morning, Afternoon or Evening",
    ],
    [
      "there are too many guests",
      { guestCount: 11 },
      "Number of guests must be a whole number from 1 to 10",
    ],
    [
      "the note is too long",
      { note: "x".repeat(501) },
      "Note must be 500 characters or less",
    ],
    [
      "an unknown field is sent",
      { discountCode: "SAVE10" },
      "Unknown field: discountCode",
    ],
  ])("explains in plain words when %s", async (_label, overrides, message) => {
    const res = await postBooking(validBody(overrides));

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { message } });
  });

  it("never shows Zod wording in a message", async () => {
    const changes = [
      { date: undefined },
      { date: "2099-02-30" },
      { time: undefined },
      { guestCount: 0 },
      { guestCount: 1.5 },
      { note: 5 },
    ];

    for (const change of changes) {
      const res = await postBooking(validBody(change));

      expect(res.status).toBe(400);
      expect(res.body.error.message).not.toMatch(ZOD_WORDING);
    }
  });

  it("accepts a note with several lines", async () => {
    const note = "Window seat\nWe bring a baby chair";

    const res = await postBooking(validBody({ note }));

    expect(res.status).toBe(201);
    expect(res.body.note).toBe(note);
  });

  it("books today and saves every field", async () => {
    const body = validBody({
      date: new Date().toLocaleDateString("en-CA"),
      time: "Evening",
      note: "Window seat",
    });

    const res = await postBooking(body);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      ...body,
      date: `${body.date}T00:00:00.000Z`,
      name: customer.username,
      phone: customer.phone,
      userId: customer.id,
    });
  });

  it("accepts two bookings sharing a slot while under 40 total", async () => {
    const date = futureDate(20);

    const first = await postBooking(
      validBody({ date, time: "Afternoon", guestCount: 10 }),
    );
    const second = await postBooking(
      validBody({ date, time: "Afternoon", guestCount: 10 }),
    );

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
  });

  it("returns 409 when a slot would exceed 40 guests", async () => {
    const date = futureDate(30);
    const slot = { date, time: "Evening", guestCount: 10 };

    const fillResults = await Promise.all(
      Array.from({ length: 4 }, () => postBooking(validBody(slot))),
    );
    const overflow = await postBooking(
      validBody({ date, time: "Evening", guestCount: 1 }),
    );

    expect(fillResults.map((res) => res.status)).toEqual(Array(4).fill(201));
    expect(overflow.status).toBe(409);
  });

  it("counts the 40 limit per date and time", async () => {
    const date = futureDate(50);
    const full = { date, time: "Morning", guestCount: 10 };
    for (let i = 0; i < 4; i++) await postBooking(validBody(full));

    const otherTime = await postBooking(
      validBody({ ...full, time: "Evening" }),
    );
    const otherDate = await postBooking(
      validBody({ ...full, date: futureDate(51) }),
    );

    expect(otherTime.status).toBe(201);
    expect(otherDate.status).toBe(201);
  });

  it("never goes over 40 when bookings arrive at the same time", async () => {
    const slot = { date: futureDate(40), time: "Morning", guestCount: 10 };
    const sendOnce = (count: number) =>
      Promise.all(
        Array.from({ length: count }, () => postBooking(validBody(slot))),
      );
    await sendOnce(3); // 30 guests saved, so there is room for one more

    const results = await sendOnce(10);

    expect(results.filter((res) => res.status === 201)).toHaveLength(1);
    expect(results.filter((res) => res.status === 409)).toHaveLength(9);
  });
});

describe("POST /api/bookings and the logged-in user", () => {
  it("gives 401 without login and saves nothing", async () => {
    const before = await prisma.booking.count();

    const res = await request(app).post("/api/bookings").send(validBody());

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { message: "Please log in" } });
    expect(await prisma.booking.count()).toBe(before);
  });

  it("saves the user's id, username (as the name) and phone", async () => {
    const res = await postBooking(validBody());

    expect(res.status).toBe(201);
    const saved = await prisma.booking.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(saved).toMatchObject({
      name: customer.username,
      phone: customer.phone,
      userId: customer.id,
    });
  });

  it("gives 401 when the account was deleted after login", async () => {
    const gone = await makeCustomer("gone", "555-0000");
    await prisma.user.delete({ where: { id: gone.user.id } });

    const res = await postBooking(validBody(), gone.cookie);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: { message: "Please log in" } });
  });

  it("gives 401 when the account is deleted while the booking is saved", async () => {
    const gone = await makeCustomer("gone", "555-0000");
    // The user is read first, then deleted before the booking is saved.
    // The delete runs outside the booking's transaction, like a real one would.
    vi.spyOn(customerDetails, "getCustomerDetails").mockImplementationOnce(
      async () => {
        await prisma.user.delete({ where: { id: gone.user.id } });
        return {
          userId: gone.user.id,
          name: gone.user.username,
          phone: gone.user.phone,
        };
      },
    );

    const res = await postBooking(validBody(), gone.cookie);

    expect(res.status).toBe(401);
    expect(
      await prisma.booking.count({ where: { name: gone.user.username } }),
    ).toBe(0);
  });

  it("keeps the booking when the account is deleted, without a user", async () => {
    const owner = await makeCustomer("owner", "555-0001");
    const res = await postBooking(validBody(), owner.cookie);
    expect(res.status).toBe(201);

    await prisma.user.delete({ where: { id: owner.user.id } });

    const saved = await prisma.booking.findUniqueOrThrow({
      where: { id: res.body.id },
    });
    expect(saved).toMatchObject({
      userId: null,
      name: owner.user.username,
      phone: "555-0001",
    });
  });
});

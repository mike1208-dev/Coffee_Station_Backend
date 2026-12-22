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

import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../../app.js";
import { prisma } from "../../config/prisma.js";

describe("GET /api/products", () => {
  it("returns all products", async () => {
    const res = await request(app).get("/api/products");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(await prisma.product.count());
    expect(res.body).toContainEqual({
      id: expect.any(String),
      name: "Classic Latte",
      category: "Coffee",
      description: "Rich espresso with steamed milk and a light layer of foam.",
      price: 4.5,
      imageUrl: "/images/coffee-1.avif",
      rating: 4.8,
    });
  });

  it("returns products in the Menu tab order, then by name", async () => {
    const categoryOrder = ["Coffee", "Tea", "Breakfast", "Desserts", "Combos"];

    const res = await request(app).get("/api/products");

    expect(res.status).toBe(200);
    const sorted = [...res.body].sort(
      (a, b) =>
        categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category) ||
        a.name.localeCompare(b.name),
    );
    expect(res.body).toEqual(sorted);
  });

  it("returns only products in the given category", async () => {
    const res = await request(app).get("/api/products?category=Coffee");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(
      await prisma.product.count({ where: { category: "Coffee" } }),
    );
    for (const product of res.body) {
      expect(product.category).toBe("Coffee");
    }
  });

  it("returns 400 for an invalid category", async () => {
    const res = await request(app).get(
      "/api/products?category=NotARealCategory",
    );

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        message: "Category must be Coffee, Tea, Breakfast, Desserts or Combos",
      },
    });
  });
});

describe("GET /api/products pages", () => {
  const getIds = async (query = "") => {
    const res = await request(app).get(`/api/products${query}`);
    expect(res.status).toBe(200);
    return res.body.map((product: { id: string }) => product.id);
  };

  it("returns at most `limit` products, from the start of the list", async () => {
    const all = await getIds();

    expect(await getIds("?limit=5")).toEqual(all.slice(0, 5));
  });

  it("returns the next products on page 2, without overlap", async () => {
    const all = await getIds();

    expect(await getIds("?limit=5&page=2")).toEqual(all.slice(5, 10));
  });

  it("returns an empty list after the last page", async () => {
    expect(await getIds("?page=100")).toEqual([]);
  });

  it("works together with the category filter", async () => {
    const coffee = await getIds("?category=Coffee");

    expect(await getIds("?category=Coffee&limit=2")).toEqual(
      coffee.slice(0, 2),
    );
  });

  it.each([
    ["limit=101", "Limit must be a whole number from 1 to 100"],
    ["limit=0", "Limit must be a whole number from 1 to 100"],
    ["limit=abc", "Limit must be a whole number from 1 to 100"],
    ["limit=1.5", "Limit must be a whole number from 1 to 100"],
    ["limit=1e2", "Limit must be a whole number from 1 to 100"],
    ["limit=", "Limit must be a whole number from 1 to 100"],
    ["limit=1&limit=2", "Limit must be a whole number from 1 to 100"],
    ["page=0", "Page must be a whole number from 1 to 10000"],
    ["page=abc", "Page must be a whole number from 1 to 10000"],
    ["page=10001", "Page must be a whole number from 1 to 10000"],
  ])("returns 400 for %s", async (query, message) => {
    const res = await request(app).get(`/api/products?${query}`);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { message } });
  });
});

import type { Request, Response } from "express";
import { validate } from "../../common/validate.js";
import { categoryQuerySchema } from "./products.schema.js";
import { listProducts } from "./products.service.js";

export async function getProducts(req: Request, res: Response) {
  const category = validate(categoryQuerySchema, req.query.category);
  const products = await listProducts(category);

  res.json(
    products.map((product) => ({
      ...product,
      price: product.price.toNumber(),
    })),
  );
}

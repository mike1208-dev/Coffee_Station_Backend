import type { Request, Response } from "express";
import { validate } from "../../common/validate.js";
import { productsQuerySchema } from "./products.schema.js";
import { listProducts } from "./products.service.js";

export async function getProducts(req: Request, res: Response) {
  const query = validate(productsQuerySchema, req.query);
  const products = await listProducts(query);

  res.json(
    products.map((product) => ({
      ...product,
      price: product.price.toNumber(),
    })),
  );
}

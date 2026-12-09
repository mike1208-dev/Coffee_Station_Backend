import { randomUUID } from "node:crypto";

export const generateOrderNumber = (): string =>
  `ORD-${randomUUID().slice(0, 8).toUpperCase()}`;

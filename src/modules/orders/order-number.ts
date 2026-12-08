import { randomUUID } from "node:crypto";

export function generateOrderNumber(): string {
  return `ORD-${randomUUID().slice(0, 8).toUpperCase()}`;
}

import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { Request } from "express";
import { ipKeyGenerator } from "express-rate-limit";
import { env } from "../config/env.js";

const sha256 = (value: string) => createHash("sha256").update(value).digest();

// Compared in constant time, so the answer time does not reveal the secret.
// Both sides are hashed first, because timingSafeEqual needs equal lengths.
const isProxySecret = (value: string) =>
  timingSafeEqual(sha256(value), sha256(env.PROXY_SECRET));

// The visitor's IP. Requests from the website come through its proxy
// (Cloudflare Pages), so req.ip is Cloudflare's address; the proxy sends the
// real one in X-Visitor-IP. That header is trusted only together with the
// right X-Proxy-Secret, so someone who calls the API directly cannot fake it.
export const clientIp = (req: Request): string | undefined => {
  const secret = req.get("X-Proxy-Secret");
  const visitorIp = req.get("X-Visitor-IP")?.trim();
  if (secret && visitorIp && isIP(visitorIp) && isProxySecret(secret)) {
    return visitorIp;
  }
  return req.ip;
};

// The rate limits count per visitor. ipKeyGenerator groups IPv6 addresses by
// network (/56), so one visitor cannot get round a limit by changing addresses.
export const rateLimitKey = (req: Request): string =>
  ipKeyGenerator(clientIp(req) ?? "unknown");

import cors from "cors";
import express from "express";
import { errorHandler, notFoundHandler } from "./common/error-handler.js";
import { mainRouter } from "./routes/index.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { env } from "./config/env.js";
import { requireJsonBody } from "./common/require-json-body.js";
import { fileURLToPath } from "node:url";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY);

app.use(cors({ origin: [env.CORS_ORIGIN] }));
app.use(requireJsonBody);
app.use(express.json());

// public/ sits next to src/ and dist/, so this path works in dev and in the build.
const imagesDir = fileURLToPath(new URL("../public/images", import.meta.url));
// The images never change, so browsers may keep them for a year.
app.use(
  "/images",
  express.static(imagesDir, { immutable: true, maxAge: "1y", index: false }),
);
app.use("/health", healthRouter);
app.use("/api", mainRouter);
app.use(notFoundHandler);
app.use(errorHandler);

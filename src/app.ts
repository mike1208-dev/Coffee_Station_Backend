import cors from "cors";
import express from "express";
import { errorHandler, notFoundHandler } from "./common/error-handler.js";
import { mainRouter } from "./routes/index.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { env } from "./config/env.js";
import { requireJsonBody } from "./common/require-json-body.js";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY);

app.use(cors({ origin: [env.CORS_ORIGIN] }));
app.use(requireJsonBody);
app.use(express.json());

app.use("/health", healthRouter);
app.use("/api", mainRouter);
app.use(notFoundHandler);
app.use(errorHandler);

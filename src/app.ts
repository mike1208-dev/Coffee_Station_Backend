import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { errorHandler, notFoundHandler } from "./common/error-handler.js";
import { mainRouter } from "./routes/index.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { env } from "./config/env.js";
import { requireJsonBody } from "./common/require-json-body.js";
import { requireSameOrigin } from "./common/require-same-origin.js";

export const app = express();
app.disable("x-powered-by");
app.set("trust proxy", env.TRUST_PROXY);

// credentials: the browser may send the login cookies, but only from CORS_ORIGIN.
app.use(cors({ origin: [env.CORS_ORIGIN], credentials: true }));
app.use(requireSameOrigin);
app.use(requireJsonBody);
app.use(express.json());
app.use(cookieParser());

app.use("/health", healthRouter);
app.use("/api", mainRouter);
app.use(notFoundHandler);
app.use(errorHandler);

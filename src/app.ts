import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import type { Db } from "mongodb";
import { toNodeHandler } from "better-auth/node";
import type { AuthInstance } from "./auth/auth.ts";
import { env } from "./config/env.ts";
import { adminRoutes } from "./features/admin/admin.routes.ts";
import { aiRoutes } from "./features/ai/ai.routes.ts";
import { publicBatchReadRoutes, publicBatchRoutes, operatorBatchRoutes } from "./features/batch/batch.routes.ts";
import { cropRoutes } from "./features/crop/crop.routes.ts";
import { operatorOrderRoutes, orderRoutes } from "./features/order/order.routes.ts";
import { operatorApplicationRoutes, operatorDashboardRoutes } from "./features/operator/operator.routes.ts";
import { paymentRoutes } from "./features/payment/payment.routes.ts";

export function createApp(auth: AuthInstance, database: Db) {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.all(/^\/api\/auth(?:\/.*)?$/, toNodeHandler(auth));
  app.use(express.json({ limit: "64kb" }));
  app.use(express.urlencoded({ extended: false, limit: "64kb" }));

  app.get("/api/health", (_request, response) => {
    const databaseConnected = mongoose.connection.readyState === 1;
    response.status(databaseConnected ? 200 : 503).json({
      status: databaseConnected ? "ok" : "unavailable",
      database: databaseConnected ? "connected" : "disconnected",
    });
  });
  app.use("/api/batches", publicBatchRoutes(auth, database));
  app.use("/api/products", publicBatchReadRoutes());
  app.use("/api/operator/batches", operatorBatchRoutes(auth, database));
  app.use("/api/operator/orders", operatorOrderRoutes(auth, database));
  app.use("/api/operator", operatorDashboardRoutes(auth, database));
  app.use("/api/operators", operatorApplicationRoutes(auth, database));
  app.use("/api/crops", cropRoutes(auth, database));
  app.use("/api/orders", orderRoutes(auth, database));
  app.use("/api/payments", paymentRoutes(auth, database));
  app.use("/api/ai", aiRoutes(auth, database));
  app.use("/api/admin", adminRoutes(auth, database));

  app.use((_request, response) => {
    response.status(404).json({ message: "Route not found." });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (response.headersSent) return;
    if (typeof error === "object" && error !== null && "status" in error &&
      typeof error.status === "number" && error.status >= 400 && error.status < 600) {
      response.status(error.status).json({ message: error.message });
      return;
    }
    if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
      response.status(400).json({ message: "Invalid request data." });
      return;
    }
    console.error("API request failed:", error);
    response.status(500).json({ message: "The request could not be completed." });
  };
  app.use(errorHandler);
  return app;
}

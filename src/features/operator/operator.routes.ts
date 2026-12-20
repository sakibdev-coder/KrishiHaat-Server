import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import type { Db } from "mongodb";
import { verifyOperator, verifyToken, verifyUser } from "../../auth/roles.ts";
import {
  getOperatorBatchOrders, getOperatorDashboardAnalytics, postOperatorApplication,
} from "./operator.controller.ts";

export function operatorApplicationRoutes(auth: AuthInstance, database: Db) {
  return Router().post("/apply", verifyToken(auth), verifyUser(database), postOperatorApplication);
}

export function operatorDashboardRoutes(auth: AuthInstance, database: Db) {
  const operator = [verifyToken(auth), verifyOperator(database)];
  return Router()
    .get("/analytics", ...operator, getOperatorDashboardAnalytics)
    .get("/stats", ...operator, getOperatorDashboardAnalytics)
    .get("/batches/:id/orders", ...operator, getOperatorBatchOrders);
}

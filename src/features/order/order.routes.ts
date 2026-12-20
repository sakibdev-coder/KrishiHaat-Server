import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import type { Db } from "mongodb";
import { getAuthenticatedUser, verifyOperator, verifyToken, verifyUser } from "../../auth/roles.ts";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { listOperatorOrders } from "./order.service.ts";
import { getBuyerOrderDetails, getBuyerOrders, getBuyerStats, postOrder } from "./order.controller.ts";
import { postOrderReview } from "../review/review.controller.ts";
import { getBuyerInvoice } from "./invoice.controller.ts";

export function orderRoutes(auth: AuthInstance, database: Db) {
  const user = [verifyToken(auth), verifyUser(database)];
  return Router()
    .get("/stats", ...user, getBuyerStats)
    .get("/", ...user, getBuyerOrders)
    .get("/my", ...user, getBuyerOrders)
    .get("/:id/invoice", ...user, getBuyerInvoice)
    .get("/:id", ...user, getBuyerOrderDetails)
    .post("/:id/review", ...user, postOrderReview)
    .post("/", ...user, postOrder);
}

export function operatorOrderRoutes(auth: AuthInstance, database: Db) {
  const operator = [verifyToken(auth), verifyOperator(database)];
  return Router().get("/", ...operator, asyncRoute(async (request, response) => {
    const user = getAuthenticatedUser(request);
    response.json(await listOperatorOrders(user.email, false));
  }));
}

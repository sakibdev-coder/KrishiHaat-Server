import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import { AuthRequest, requireRoles } from "../../auth/roles.ts";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { listOperatorOrders } from "./order.service.ts";
import { getBuyerOrders, postOrder } from "./order.controller.ts";

export function orderRoutes(auth: AuthInstance) {
  const buyer = requireRoles(auth, "buyer");
  return Router().get("/", buyer, getBuyerOrders).post("/", buyer, postOrder);
}

export function operatorOrderRoutes(auth: AuthInstance) {
  const operator = requireRoles(auth, "operator", "admin");
  return Router().get("/", operator, asyncRoute(async (request, response) => {
    const user = (request as AuthRequest).user!;
    response.json(await listOperatorOrders(user.id, user.role === "admin"));
  }));
}

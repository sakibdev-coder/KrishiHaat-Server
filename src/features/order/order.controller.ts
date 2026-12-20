import mongoose from "mongoose";
import { z } from "zod";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { getAuthenticatedUser } from "../../auth/roles.ts";
import { createOrder, getBuyerOrderStats, getBuyerOrderSummary, listBuyerOrders } from "./order.service.ts";

export const getBuyerOrders = asyncRoute(async (request, response) => {
  const user = getAuthenticatedUser(request);
  response.json(await listBuyerOrders(user.email));
});

export const getBuyerStats = asyncRoute(async (request, response) => {
  const user = getAuthenticatedUser(request);
  response.json(await getBuyerOrderStats(user.email));
});

export const getBuyerOrderDetails = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string") throw new HttpError(404, "Order not found.");
  const user = getAuthenticatedUser(request);
  response.json(await getBuyerOrderSummary(id, user.email));
});

export const orderInput = z.object({
  buyerPhone: z.string().trim().min(5).max(30),
  deliveryAddress: z.string().trim().min(1).max(500),
  deliveryDistrict: z.string().trim().min(2).max(80),
  batchId: z.string().refine(mongoose.isValidObjectId),
  quantityKg: z.number().int().min(1),
});

export const postOrder = asyncRoute(async (request, response) => {
  const parsed = orderInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Enter valid buyer, delivery, batch, and quantity details.");
  const user = getAuthenticatedUser(request);
  const order = await createOrder({
    ...parsed.data,
    buyerName: user.name,
    buyerEmail: user.email,
  });
  response.status(201).json({
    orderId: order.id,
    totalAmount: order.totalAmount,
    status: order.status,
    paymentStatus: order.paymentStatus,
  });
});

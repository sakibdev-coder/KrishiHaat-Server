import mongoose from "mongoose";
import { z } from "zod";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { AuthRequest } from "../../auth/roles.ts";
import { createReservedOrder, listBuyerOrders } from "./order.service.ts";

export const getBuyerOrders = asyncRoute(async (request, response) => {
  const user = (request as AuthRequest).user!;
  response.json(await listBuyerOrders(user.id));
});

export const orderInput = z.object({
  buyer: z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(5).max(30),
  }),
  deliveryAddress: z.string().trim().min(1).max(500),
  items: z.array(z.object({
    productId: z.string().refine(mongoose.isValidObjectId),
    quantityKg: z.number().int().min(1).max(100_000),
  })).min(1).max(20),
});

export const postOrder = asyncRoute(async (request, response) => {
  const parsed = orderInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Enter valid buyer, delivery, and item details.");
  const order = await createReservedOrder({
    ...parsed.data,
    buyer: { ...parsed.data.buyer, email: parsed.data.buyer.email.toLowerCase() },
    userId: (request as AuthRequest).user?.id,
  });
  response.status(201).json({
    orderId: order.id,
    totalAmount: order.totalAmount,
    status: order.status,
    paymentStatus: order.paymentStatus,
  });
});

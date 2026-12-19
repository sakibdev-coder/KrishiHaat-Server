import mongoose from "mongoose";
import { HttpError } from "../../common/errors.ts";
import { reserveBatchStock, restoreBatchStock } from "../batch/batch.service.ts";
import { Order } from "./order.model.ts";
import { Batch } from "../batch/batch.model.ts";

type NewOrder = {
  buyer: { name: string; email: string; phone: string };
  deliveryAddress: string;
  items: Array<{ productId: string; quantityKg: number }>;
  userId?: string;
};

export async function createReservedOrder(input: NewOrder) {
  const quantities = new Map<string, number>();
  for (const item of input.items) {
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantityKg);
  }

  const reserved: Array<{ batchId: string; quantityKg: number }> = [];
  try {
    const items = [];
    let deliveryCharge = 0;
    for (const [batchId, quantityKg] of quantities) {
      const batch = await reserveBatchStock(batchId, quantityKg);
      reserved.push({ batchId, quantityKg });
      deliveryCharge += batch.deliveryCharge ?? 0;
      items.push({
        product: batch._id,
        name: batch.name,
        quantityKg,
        pricePerKg: batch.pricePerKg,
      });
    }

    const subtotal = items.reduce((total, item) => total + item.quantityKg * item.pricePerKg, 0);
    const totalAmount = Math.round((subtotal + deliveryCharge) * 100) / 100;
    const order = await Order.create({
      buyer: input.buyer,
      deliveryAddress: input.deliveryAddress,
      items,
      deliveryCharge,
      totalAmount,
      userId: input.userId,
    });
    return order;
  } catch (error) {
    await Promise.all(reserved.map(({ batchId, quantityKg }) => restoreBatchStock(batchId, quantityKg)));
    throw error;
  }
}

export async function getOrderForPayment(orderId: string) {
  if (!mongoose.isValidObjectId(orderId)) throw new HttpError(400, "Invalid order id.");
  const order = await Order.findById(orderId);
  if (!order) throw new HttpError(404, "Order not found.");
  if (order.status === "cancelled") throw new HttpError(409, "Cancelled orders cannot be paid.");
  return order;
}

export async function listBuyerOrders(userId: string) {
  return Order.find({ userId }).sort({ createdAt: -1 }).lean();
}

export async function listOperatorOrders(userId: string, isAdmin: boolean) {
  const batches = await Batch.find(isAdmin ? {} : { operatorId: userId }).select("_id").lean();
  return Order.find({ "items.product": { $in: batches.map((batch) => batch._id) } })
    .sort({ createdAt: -1 })
    .lean();
}

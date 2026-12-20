import mongoose from "mongoose";
import { HttpError } from "../../common/errors.ts";
import { getOrderableBatch } from "../batch/batch.service.ts";
import { Order } from "./order.model.ts";
import { Batch } from "../batch/batch.model.ts";
import { Payment } from "../payment/payment.model.ts";
import { listReviewsForOrders } from "../review/review.service.ts";

type NewOrder = {
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  deliveryAddress: string;
  deliveryDistrict: string;
  batchId: string;
  quantityKg: number;
};

export async function createOrder(input: NewOrder) {
  const batch = await getOrderableBatch(input.batchId, input.quantityKg);
  const deliveryCharge = batch.deliveryCharge ?? 0;
  const subtotal = input.quantityKg * batch.pricePerKg;
  const totalAmount = Math.round((subtotal + deliveryCharge) * 100) / 100;
  return Order.create({
    batchId: batch._id,
    batchTitle: batch.title,
    cropName: batch.cropName,
    image: batch.image,
    harvestDate: batch.harvestDate,
    operatorEmail: batch.operatorEmail,
    farmName: batch.farmName,
    buyerName: input.buyerName,
    buyerEmail: input.buyerEmail.toLowerCase(),
    buyerPhone: input.buyerPhone,
    deliveryAddress: input.deliveryAddress,
    deliveryDistrict: input.deliveryDistrict,
    quantityKg: input.quantityKg,
    pricePerKg: batch.pricePerKg,
    deliveryCharge,
    totalAmount,
  });
}

export async function getOrderForPayment(orderId: string) {
  if (!mongoose.isValidObjectId(orderId)) throw new HttpError(400, "Invalid order id.");
  const order = await Order.findById(orderId);
  if (!order) throw new HttpError(404, "Order not found.");
  const canRetryFailedPayment = order.status === "failed" && order.paymentStatus === "unpaid";
  const firstPayment = order.status === "pending" && order.paymentStatus === "unpaid" && !order.tranId;
  if (!firstPayment && !canRetryFailedPayment) {
    throw new HttpError(409, "This order is not available for payment.");
  }
  return order;
}

export async function listBuyerOrders(buyerEmail: string) {
  const orders = await Order.find({ buyerEmail: buyerEmail.toLowerCase() }).sort({ createdAt: -1 }).lean();
  const reviews = await listReviewsForOrders(orders.map((order) => order._id));
  const reviewByOrder = new Map(reviews.map((review) => [String(review.orderId), review]));
  return orders.map((order) => ({
    ...order,
    review: reviewByOrder.get(String(order._id)) ?? null,
  }));
}

export async function getBuyerOrderSummary(orderId: string, buyerEmail: string) {
  if (!mongoose.isValidObjectId(orderId)) throw new HttpError(404, "Order not found.");
  const order = await Order.findOne({
    _id: orderId,
    buyerEmail: buyerEmail.toLowerCase(),
  }).select("_id batchId batchTitle cropName quantityKg totalAmount tranId status paymentStatus").lean();
  if (!order) throw new HttpError(404, "Order not found.");
  return order;
}

export async function getBuyerOrderStats(buyerEmail: string) {
  const email = buyerEmail.toLowerCase();
  const [orders, purchases] = await Promise.all([
    Order.aggregate(buildBuyerOrderStatsPipeline(email)),
    Payment.aggregate(buildBuyerPurchasesPipeline(email)),
  ]);
  return {
    totalOrders: orders[0]?.totalOrders ?? 0,
    activeOrders: orders[0]?.activeOrders ?? 0,
    totalKgPurchased: purchases[0]?.totalKgPurchased ?? 0,
    totalSpent: purchases[0]?.totalSpent ?? 0,
  };
}

export function buildBuyerOrderStatsPipeline(buyerEmail: string) {
  return [
    { $match: { buyerEmail } },
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        activeOrders: {
          $sum: { $cond: [{ $in: ["$status", ["confirmed", "dispatched"]] }, 1, 0] },
        },
      },
    },
  ];
}

export function buildBuyerPurchasesPipeline(buyerEmail: string) {
  return [
    { $match: { buyerEmail, status: "VALID" } },
    { $lookup: { from: "orders", localField: "orderId", foreignField: "_id", as: "order" } },
    { $unwind: "$order" },
    {
      $group: {
        _id: "$orderId",
        spent: { $sum: "$amount" },
        kg: { $first: "$order.quantityKg" },
      },
    },
    {
      $group: {
        _id: null,
        totalKgPurchased: { $sum: "$kg" },
        totalSpent: { $sum: "$spent" },
      },
    },
  ];
}

export async function listOperatorOrders(operatorEmail: string, isAdmin: boolean) {
  const batches = await Batch.find(isAdmin ? {} : { operatorEmail: operatorEmail.toLowerCase() }).select("_id").lean();
  return Order.find({ batchId: { $in: batches.map((batch) => batch._id) } })
    .sort({ createdAt: -1 })
    .lean();
}

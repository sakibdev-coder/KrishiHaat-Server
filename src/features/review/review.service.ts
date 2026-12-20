import mongoose from "mongoose";
import { MongoServerError } from "mongodb";
import { HttpError } from "../../common/errors.ts";
import { Order } from "../order/order.model.ts";
import { Review } from "./review.model.ts";

export async function saveBuyerReview(
  orderId: string,
  buyerEmail: string,
  input: { rating: number; comment: string },
) {
  if (!mongoose.isValidObjectId(orderId)) throw new HttpError(404, "Delivered order not found.");
  const order = await Order.findOne({
    _id: orderId,
    buyerEmail: buyerEmail.toLowerCase(),
    status: "delivered",
  }).select("_id batchId operatorEmail").lean();
  if (!order) throw new HttpError(409, "Only the buyer of a delivered order can review it.");

  const update = {
    $set: {
      batchId: order.batchId,
      operatorEmail: order.operatorEmail,
      rating: input.rating,
      comment: input.comment,
    },
  };
  try {
    return await Review.findOneAndUpdate(
      { orderId: order._id },
      update,
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).select("_id orderId batchId rating comment createdAt updatedAt").lean();
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    return Review.findOneAndUpdate(
      { orderId: order._id },
      update,
      { new: true, runValidators: true },
    ).select("_id orderId batchId rating comment createdAt updatedAt").lean();
  }
}

export async function listReviewsForOrders(orderIds: mongoose.Types.ObjectId[]) {
  if (orderIds.length === 0) return [];
  return Review.find({ orderId: { $in: orderIds } })
    .select("orderId rating comment createdAt updatedAt")
    .lean();
}

export async function getFarmRatingSummaries(operatorEmails: string[]) {
  if (operatorEmails.length === 0) return [];
  return Review.aggregate<{
    _id: string;
    averageRating: number;
    reviewCount: number;
  }>([
    { $match: { operatorEmail: { $in: operatorEmails } } },
    {
      $group: {
        _id: "$operatorEmail",
        averageRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 },
      },
    },
  ]);
}

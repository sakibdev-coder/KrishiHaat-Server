import { ObjectId } from "mongodb";
import { mongoClient } from "../../config/database.ts";
import { HttpError } from "../../common/errors.ts";
import { Batch } from "../batch/batch.model.ts";
import { Order } from "../order/order.model.ts";
import { Payment } from "../payment/payment.model.ts";

type ApplicationInput = {
  email: string;
  farmName: string;
  district: string;
  phone: string;
  note: string;
};

export async function createOperatorApplication(input: ApplicationInput) {
  const users = mongoClient.db().collection("user");
  const user = await users.findOne({ email: input.email.toLowerCase() });
  if (!user) throw new HttpError(404, "Applicant account could not be found.");

  const status = user.operatorApplicationStatus;
  if (status === "pending") throw new HttpError(409, "Your operator application is already under review.");
  if (status === "verified" || (user.role === "operator" && user.isVerified === true)) {
    throw new HttpError(409, "This account is already a verified operator.");
  }
  if (user.role === "operator") {
    throw new HttpError(409, "This operator account is awaiting admin verification.");
  }
  const application = {
    operatorApplicationId: new ObjectId().toHexString(),
    operatorApplicationStatus: "pending",
    farmName: input.farmName,
    district: input.district,
    phone: input.phone,
    operatorApplicationNote: input.note,
    operatorApplicationSubmittedAt: new Date().toISOString(),
  };
  const updated = await users.updateOne(
    {
      _id: user._id,
      operatorApplicationStatus: { $ne: "pending" },
      role: { $ne: "operator" },
    },
    { $set: application },
  );
  if (updated.matchedCount !== 1) {
    throw new HttpError(409, "Your operator application changed while it was being submitted.");
  }
  return {
    id: application.operatorApplicationId,
    status: application.operatorApplicationStatus,
  };
}

export async function getOperatorAnalytics(operatorEmail: string) {
  const email = operatorEmail.toLowerCase();
  const [batches, sales] = await Promise.all([
    Batch.aggregate([
      { $match: { operatorEmail: email } },
      {
        $group: {
          _id: null,
          totalBatches: { $sum: 1 },
          openBatches: { $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] } },
        },
      },
    ]),
    Payment.aggregate(buildOperatorSalesPipeline(email)),
  ]);
  return {
    totalBatches: batches[0]?.totalBatches ?? 0,
    openBatches: batches[0]?.openBatches ?? 0,
    totalKgSold: sales[0]?.totalKgSold ?? 0,
    totalRevenue: sales[0]?.totalRevenue ?? 0,
  };
}

export function buildOperatorSalesPipeline(operatorEmail?: string, batchId?: ObjectId) {
  return [
    { $match: { status: "VALID", ...(batchId ? { batchId } : {}) } },
    { $lookup: { from: "batches", localField: "batchId", foreignField: "_id", as: "batch" } },
    { $unwind: "$batch" },
    ...(operatorEmail ? [{ $match: { "batch.operatorEmail": operatorEmail.toLowerCase() } }] : []),
    { $lookup: { from: "orders", localField: "orderId", foreignField: "_id", as: "order" } },
    { $unwind: "$order" },
    {
      $group: {
        _id: "$orderId",
        revenue: { $sum: "$amount" },
        kgSold: { $first: "$order.quantityKg" },
      },
    },
    {
      $group: {
        _id: null,
        totalRevenue: { $sum: "$revenue" },
        totalKgSold: { $sum: "$kgSold" },
      },
    },
  ];
}

export async function getOperatorBatchReport(batchId: string, operatorEmail: string, isAdmin: boolean) {
  const batch = await Batch.findOne({
    _id: batchId,
    ...(isAdmin ? {} : { operatorEmail: operatorEmail.toLowerCase() }),
  }).lean();
  if (!batch) throw new HttpError(404, "Batch not found.");

  const [totalOrders, sales, orders] = await Promise.all([
    Order.countDocuments({ batchId: batch._id }),
    Payment.aggregate(buildOperatorSalesPipeline(isAdmin ? undefined : operatorEmail, batch._id)),
    Order.find({ batchId: batch._id }).sort({ createdAt: -1 }).lean(),
  ]);
  return {
    batch: {
      _id: String(batch._id),
      title: batch.title,
      cropName: batch.cropName,
      district: batch.district,
      harvestDate: batch.harvestDate,
      totalKg: batch.totalKg,
      availableKg: batch.availableKg,
      status: batch.status ?? "open",
    },
    totalOrders,
    totalKgSold: sales[0]?.totalKgSold ?? 0,
    kgLeft: batch.availableKg,
    revenue: sales[0]?.totalRevenue ?? 0,
    orders,
  };
}

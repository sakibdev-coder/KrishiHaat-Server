import { Batch } from "../batch/batch.model.ts";
import { ObjectId } from "mongodb";
import { mongoClient } from "../../config/database.ts";
import { HttpError } from "../../common/errors.ts";
import { Payment } from "../payment/payment.model.ts";

export async function getMarketplaceAnalytics() {
  const chartStart = getMonthlyChartStart();
  const [batches, revenue, users, monthlyRevenue] = await Promise.all([
    Batch.aggregate([{ $group: { _id: null, totalBatches: { $sum: 1 } } }]),
    Payment.aggregate([
      { $match: { status: "VALID" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
    ]),
    mongoClient.db().collection("user").aggregate(buildAdminUserAnalyticsPipeline()).toArray(),
    Payment.aggregate(buildMonthlyRevenuePipeline(chartStart)),
  ]);
  const userStats = users[0];
  return {
    totalUsers: userStats?.totalUsers ?? 0,
    totalOperators: userStats?.totalOperators ?? 0,
    pendingOperators: userStats?.pendingOperators ?? 0,
    totalBatches: batches[0]?.totalBatches ?? 0,
    totalRevenue: revenue[0]?.totalRevenue ?? 0,
    chart: fillMonthlyRevenue(monthlyRevenue, chartStart),
  };
}

export function buildAdminUserAnalyticsPipeline() {
  return [
    {
      $group: {
        _id: null,
        totalUsers: { $sum: 1 },
        totalOperators: { $sum: { $cond: [{ $eq: ["$role", "operator"] }, 1, 0] } },
        pendingOperators: {
          $sum: {
            $cond: [
              {
                $or: [
                  { $eq: ["$operatorApplicationStatus", "pending"] },
                  { $and: [{ $eq: ["$role", "operator"] }, { $ne: ["$isVerified", true] }] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ];
}

export function getMonthlyChartStart(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  start.setUTCMonth(start.getUTCMonth() - 11);
  return start;
}

export function buildMonthlyRevenuePipeline(start: Date) {
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 12);
  return [
    { $match: { status: "VALID", createdAt: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
        value: { $sum: "$amount" },
      },
    },
    { $sort: { _id: 1 as const } },
  ];
}

function fillMonthlyRevenue(
  results: Array<{ _id: string; value: number }>,
  start: Date,
) {
  const values = new Map(results.map(({ _id, value }) => [_id, value]));
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(start);
    date.setUTCMonth(date.getUTCMonth() + index);
    const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    return { label: month, value: values.get(month) ?? 0 };
  });
}

export async function listAdminUsers(role?: string) {
  const filter = role
    ? role === "user"
      ? { role: { $in: ["user", "buyer"] } }
      : { role }
    : {};
  const users = await mongoClient.db().collection("user").find(filter, {
    projection: { name: 1, image: 1, email: 1, role: 1, district: 1, isVerified: 1, createdAt: 1 },
  }).sort({ createdAt: -1 }).toArray();
  return users.map((user) => ({
    _id: String(user._id),
    name: user.name,
    image: user.image,
    email: user.email,
    role: user.role === "buyer" ? "user" : user.role,
    district: user.district,
    isVerified: user.isVerified === true,
    createdAt: user.createdAt,
  }));
}

export async function updateOperatorVerification(userId: string, isVerified: boolean) {
  const updated = await mongoClient.db().collection("user").findOneAndUpdate(
    { _id: new ObjectId(userId), role: "operator" },
    {
      $set: {
        isVerified,
        operatorApplicationStatus: isVerified ? "verified" : "pending",
      },
    },
    { returnDocument: "after" },
  );
  if (!updated) throw new HttpError(404, "Operator account not found.");
  return { id: String(updated._id), isVerified: updated.isVerified === true };
}

export async function listAdminBatches(status?: string) {
  return Batch.find(status ? { status } : {})
    .select("title cropName category image status operatorName operatorEmail farmName district harvestDate totalKg availableKg pricePerKg createdAt")
    .sort({ createdAt: -1 })
    .lean();
}

export async function listAdminTransactions(status?: string) {
  return Payment.aggregate([
    ...(status ? [{ $match: { status } }] : []),
    { $sort: { createdAt: -1 } },
    { $lookup: { from: "orders", localField: "orderId", foreignField: "_id", as: "order" } },
    { $unwind: { path: "$order", preserveNullAndEmptyArrays: true } },
    { $lookup: { from: "batches", localField: "batchId", foreignField: "_id", as: "batch" } },
    { $unwind: { path: "$batch", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        transactionId: "$tranId",
        buyer: { $ifNull: ["$order.buyerName", "$buyerEmail"] },
        operator: { $ifNull: ["$batch.operatorName", "$operatorEmail"] },
        batchTitle: "$order.batchTitle",
        crop: "$cropName",
        amount: 1,
        method: { $ifNull: ["$cardType", ""] },
        status: 1,
        createdAt: 1,
      },
    },
  ]);
}

const userRoles = new Set(["user", "operator", "admin"]);
const batchStatuses = new Set(["open", "dispatched", "delivered", "cancelled"]);
const paymentStatuses = new Set(["VALID", "FAILED", "CANCELLED"]);

export function isAdminUserRole(value: string) {
  return userRoles.has(value);
}

export function isBatchStatus(value: string) {
  return batchStatuses.has(value);
}

export function isPaymentStatus(value: string) {
  return paymentStatuses.has(value);
}

export async function getPendingOperators() {
  const applications = await mongoClient.db().collection("user").find(
    {
      $or: [
        { operatorApplicationStatus: "pending" },
        { role: "operator", isVerified: { $ne: true } },
      ],
    },
    { projection: { name: 1, email: 1, district: 1, farmName: 1, cooperativeName: 1, operatorApplicationId: 1 } },
  ).sort({ operatorApplicationSubmittedAt: 1 }).toArray();
  return applications.map((application) => ({
    _id: String(application.operatorApplicationId ?? application._id),
    name: String(application.farmName ?? application.cooperativeName ?? application.name ?? "Operator applicant"),
    email: String(application.email),
    district: typeof application.district === "string" ? application.district : undefined,
  }));
}

export async function verifyOperator(applicationId: string) {
  const filter = ObjectId.isValid(applicationId)
    ? {
      $or: [
        { operatorApplicationId: applicationId, operatorApplicationStatus: "pending" },
        { _id: new ObjectId(applicationId), role: "operator", isVerified: { $ne: true } },
      ],
    }
    : { operatorApplicationId: applicationId, operatorApplicationStatus: "pending" };
  const promoted = await mongoClient.db().collection("user").findOneAndUpdate(
    filter,
    { $set: { role: "operator", isVerified: true, operatorApplicationStatus: "verified" } },
    { returnDocument: "after" },
  );
  if (!promoted) throw new HttpError(404, "Pending operator application not found.");
  return { id: applicationId, status: promoted.operatorApplicationStatus };
}

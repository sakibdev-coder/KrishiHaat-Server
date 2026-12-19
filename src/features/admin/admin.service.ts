import { Batch } from "../batch/batch.model.ts";
import { Order } from "../order/order.model.ts";
import { mongoClient } from "../../config/database.ts";
import { HttpError } from "../../common/errors.ts";
import { OperatorApplication } from "../operator/operator-application.model.ts";

export async function getMarketplaceAnalytics() {
  const [batchCount, stock, orderGroups, revenue, pendingOperators] = await Promise.all([
    Batch.countDocuments(),
    Batch.aggregate([{ $group: { _id: null, availableKg: { $sum: "$availableKg" } } }]),
    Order.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.aggregate([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: null, amount: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
    ]),
    OperatorApplication.countDocuments({ status: "pending" }),
  ]);
  return {
    batches: { count: batchCount, availableKg: stock[0]?.availableKg ?? 0 },
    orders: Object.fromEntries(orderGroups.map(({ _id, count }) => [_id, count])),
    paidOrders: revenue[0]?.count ?? 0,
    paidRevenue: revenue[0]?.amount ?? 0,
    currency: "BDT",
    operatorsPending: pendingOperators,
  };
}

export async function getPendingOperators() {
  const applications = await OperatorApplication.find({ status: "pending" }).sort({ createdAt: 1 }).lean();
  const users = await mongoClient.db().collection("user").find(
    { email: { $in: applications.map((application) => application.email) } },
    { projection: { name: 1, email: 1 } },
  ).toArray();
  const userByEmail = new Map(users.map((user) => [String(user.email), user]));
  return applications.map((application) => {
    const user = userByEmail.get(application.email);
    return {
      ...application,
      name: user?.name ?? application.cooperativeName,
      email: application.email,
    };
  });
}

export async function verifyOperator(applicationId: string) {
  const application = await OperatorApplication.findOne({ _id: applicationId, status: "pending" });
  if (!application) throw new HttpError(404, "Pending operator application not found.");

  const promoted = await mongoClient.db().collection("user").updateOne(
    { email: application.email },
    { $set: { role: "operator" } },
  );
  if (promoted.matchedCount !== 1) throw new HttpError(404, "Applicant account could not be found.");

  application.status = "verified";
  await application.save();
  return application;
}

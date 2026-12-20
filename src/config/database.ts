import mongoose from "mongoose";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { env } from "./env.ts";

export const mongoClient = new MongoClient(env.MONGODB_URI);

async function migrateLegacyPayments(database: Db) {
  const payments = database.collection("payments");
  const orders = database.collection("orders");
  const batches = database.collection("batches");
  const legacyPayments = payments.find({
    transactionId: { $exists: true },
    tranId: { $exists: false },
  });
  let migrated = 0;
  let skipped = 0;

  for await (const payment of legacyPayments) {
    if (typeof payment.transactionId !== "string" || !(payment.order instanceof ObjectId)) {
      skipped += 1;
      continue;
    }
    const order = await orders.findOne({ _id: payment.order });
    if (!order) {
      skipped += 1;
      continue;
    }
    const batchId = order.batchId ?? order.batch;
    if (!(batchId instanceof ObjectId)) {
      skipped += 1;
      continue;
    }
    const batch = await batches.findOne({ _id: batchId });
    const buyer = order.buyer && typeof order.buyer === "object"
      ? order.buyer as Record<string, unknown>
      : {};
    const buyerEmail = typeof order.buyerEmail === "string" ? order.buyerEmail : buyer.email;
    const operatorEmail = typeof order.operatorEmail === "string" ? order.operatorEmail : batch?.operatorEmail;
    const cropName = typeof order.cropName === "string"
      ? order.cropName
      : typeof batch?.cropName === "string"
        ? batch.cropName
        : batch?.name;
    if (typeof buyerEmail !== "string" || typeof operatorEmail !== "string" || typeof cropName !== "string") {
      skipped += 1;
      continue;
    }

    const normalizedStatus = payment.status === "valid" || payment.status === "paid"
      ? "VALID"
      : payment.status === "cancelled"
        ? "CANCELLED"
        : "FAILED";
    await payments.updateOne(
      { _id: payment._id },
      {
        $set: {
          orderId: payment.order,
          batchId,
          tranId: payment.transactionId,
          ...(typeof payment.validationId === "string" ? { valId: payment.validationId } : {}),
          amount: payment.amount,
          currency: "BDT",
          status: normalizedStatus,
          buyerEmail,
          operatorEmail,
          cropName,
        },
        $unset: {
          order: "",
          transactionId: "",
          gatewayUrl: "",
          validationId: "",
          validatedAt: "",
          updatedAt: "",
        },
      },
    );
    migrated += 1;
  }

  if (migrated > 0) console.info(`Migrated ${migrated} legacy payment record(s).`);
  if (skipped > 0) console.warn(`Skipped ${skipped} legacy payment record(s) with incomplete order snapshots.`);
}

export async function connectDatabase() {
  await Promise.all([mongoClient.connect(), mongoose.connect(env.MONGODB_URI)]);
  const database = mongoClient.db();
  const paymentCollection = database.collection("payments");
  if (await database.listCollections({ name: "payments" }).hasNext()) {
    const existingPaymentIndexes = await paymentCollection.listIndexes().toArray();
    if (existingPaymentIndexes.some((index) => index.name === "transactionId_1")) {
      await paymentCollection.dropIndex("transactionId_1");
    }
  }
  await Promise.all([
    database.collection("user").updateMany({ role: "buyer" }, { $set: { role: "user" } }),
    database.collection("user").updateMany(
      { role: "operator", isVerified: { $exists: false } },
      { $set: { isVerified: true } },
    ),
  ]);
  await migrateLegacyPayments(database);
  await Promise.all([
    database.collection("batches").createIndex({ availableKg: 1, harvestDate: 1 }),
    database.collection("crops").createIndex({ name: 1 }, { unique: true }),
    paymentCollection.createIndex({ tranId: 1 }, { unique: true, sparse: true }),
    database.collection("user").createIndex(
      { operatorApplicationId: 1 },
      { unique: true, sparse: true },
    ),
    database.collection("user").createIndex({
      operatorApplicationStatus: 1,
      operatorApplicationSubmittedAt: 1,
    }),
  ]);
  return database;
}

export async function closeDatabase() {
  await Promise.all([mongoClient.close(), mongoose.disconnect()]);
}

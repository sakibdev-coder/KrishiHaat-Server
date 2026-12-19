import mongoose from "mongoose";
import { MongoClient } from "mongodb";
import { env } from "./env.ts";

export const mongoClient = new MongoClient(env.MONGODB_URI);

export async function connectDatabase() {
  await Promise.all([mongoClient.connect(), mongoose.connect(env.MONGODB_URI)]);
  const database = mongoClient.db();
  await Promise.all([
    database.collection("products").createIndex({ availableKg: 1, harvestDate: 1 }),
    database.collection("payments").createIndex({ transactionId: 1 }, { unique: true }),
  ]);
  return database;
}

export async function closeDatabase() {
  await Promise.all([mongoClient.close(), mongoose.disconnect()]);
}

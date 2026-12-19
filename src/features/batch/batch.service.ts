import { Batch, type BatchRecord } from "./batch.model.ts";
import { HttpError } from "../../common/errors.ts";
import { Order } from "../order/order.model.ts";
import { Crop } from "../crop/crop.model.ts";

export async function listAvailableBatches() {
  return Batch.find({ status: "open" }).sort({ harvestDate: 1 }).lean();
}

export async function listOperatorBatches(userId: string, isAdmin: boolean) {
  return Batch.find(isAdmin ? {} : { operatorId: userId }).sort({ createdAt: -1 }).lean();
}

export async function createBatch(input: BatchRecord) {
  if (!input.crop) return Batch.create(input);
  const crop = await Crop.findById(input.crop).lean();
  if (!crop) throw new HttpError(404, "Crop not found.");
  return Batch.create({
    ...input,
    name: crop.name,
    category: crop.category,
    emoji: crop.emoji,
    color: crop.color,
  });
}

export async function updateBatch(id: string, userId: string, isAdmin: boolean, update: Partial<BatchRecord>) {
  const updated = await Batch.findOneAndUpdate(
    { _id: id, ...(isAdmin ? {} : { operatorId: userId }) },
    { $set: update },
    { new: true, runValidators: true },
  );
  if (!updated) throw new HttpError(404, "Batch not found.");
  return updated;
}

export async function updateBatchStatus(
  id: string,
  userId: string,
  isAdmin: boolean,
  status: NonNullable<BatchRecord["status"]>,
) {
  const batch = await Batch.findOne({ _id: id, ...(isAdmin ? {} : { operatorId: userId }) });
  if (!batch) throw new HttpError(404, "Batch not found.");

  const allowed: Record<string, string[]> = {
    open: ["dispatched", "cancelled"],
    dispatched: ["delivered"],
  };
  if (!allowed[batch.status ?? "open"]?.includes(status)) {
    throw new HttpError(409, "Batch status cannot move through that transition.");
  }

  batch.status = status;
  await batch.save();

  const relatedOrders = { "items.product": batch._id, status: { $ne: "cancelled" } };
  if (status === "cancelled") {
    await Order.updateMany(
      { ...relatedOrders, paymentStatus: "paid" },
      { $set: { status: "cancelled", paymentStatus: "refund_pending" } },
    );
    await Order.updateMany(
      { ...relatedOrders, paymentStatus: { $ne: "paid" } },
      { $set: { status: "cancelled", paymentStatus: "cancelled" } },
    );
  } else {
    await Order.updateMany(relatedOrders, { $set: { status } });
  }
  return batch;
}

export async function deleteBatch(id: string, userId: string, isAdmin: boolean) {
  if (await Order.exists({ "items.product": id })) {
    throw new HttpError(409, "Batches with existing orders cannot be deleted.");
  }
  const deleted = await Batch.findOneAndDelete({ _id: id, ...(isAdmin ? {} : { operatorId: userId }) });
  if (!deleted) throw new HttpError(404, "Batch not found.");
}

export async function reserveBatchStock(batchId: string, quantityKg: number) {
  const batch = await Batch.findOneAndUpdate(
    { _id: batchId, status: "open", availableKg: { $gte: quantityKg } },
    { $inc: { availableKg: -quantityKg } },
    { new: true },
  );
  if (!batch || quantityKg < batch.minOrderKg) {
    if (batch) await Batch.updateOne({ _id: batchId }, { $inc: { availableKg: quantityKg } });
    throw new HttpError(409, "A batch has insufficient stock or is below its minimum order.");
  }
  return batch;
}

export async function restoreBatchStock(batchId: string, quantityKg: number) {
  await Batch.updateOne({ _id: batchId }, { $inc: { availableKg: quantityKg } });
}

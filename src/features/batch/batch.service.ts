import mongoose from "mongoose";
import type { Filter } from "mongodb";
import { Batch, type BatchRecord } from "./batch.model.ts";
import { HttpError } from "../../common/errors.ts";
import { Order } from "../order/order.model.ts";
import { Crop } from "../crop/crop.model.ts";
import { getFarmRatingSummaries } from "../review/review.service.ts";

type NewBatch = Omit<BatchRecord, "cropName" | "category">;
export type PublicBatchSort = "newest" | "price-asc" | "price-desc" | "harvest-date";
export type PublicBatchFilters = {
  search: string;
  category?: string;
  district?: string;
  sort: PublicBatchSort;
  page: number;
  limit: number;
  availableOnly: boolean;
  favorites?: string[];
};

export function startOfUtcDay(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function getAvailableKgAfterCapacityChange(totalKg: number, availableKg: number, nextTotalKg: number) {
  const soldKg = totalKg - availableKg;
  if (nextTotalKg < soldKg) {
    throw new HttpError(409, "Total capacity cannot be lower than the quantity already sold.");
  }
  return nextTotalKg - soldKg;
}

export function buildAvailableBatchQuery(filters: Pick<PublicBatchFilters, "search" | "category" | "district" | "availableOnly" | "favorites">): Filter<BatchRecord> {
  const query: Filter<BatchRecord> = {
    status: "open",
  };
  if (filters.category) query.category = filters.category;
  if (filters.district) query.district = filters.district;
  if (filters.availableOnly) query.availableKg = { $gt: 0 };
  if (filters.favorites) {
    query._id = { $in: filters.favorites.map((id) => new mongoose.Types.ObjectId(id)) };
  }
  const search = filters.search.trim();
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { title: { $regex: escapedSearch, $options: "i" } },
      { cropName: { $regex: escapedSearch, $options: "i" } },
    ];
  }
  return query;
}

export function getAvailableBatchSort(sort: PublicBatchSort): Record<string, 1 | -1> {
  if (sort === "price-asc") return { pricePerKg: 1 as const, _id: 1 as const };
  if (sort === "price-desc") return { pricePerKg: -1 as const, _id: 1 as const };
  if (sort === "newest") return { createdAt: -1 as const, _id: -1 as const };
  return { harvestDate: 1 as const, _id: 1 as const };
}

export async function listAvailableBatches(filters: PublicBatchFilters) {
  const query = buildAvailableBatchQuery(filters);
  const findPage = (page: number) => Batch.find(query)
    .sort(getAvailableBatchSort(filters.sort))
    .skip((page - 1) * filters.limit)
    .limit(filters.limit)
    .lean();
  const [total, requestedBatches] = await Promise.all([
    Batch.countDocuments(query),
    findPage(filters.page),
  ]);
  const totalPages = Math.ceil(total / filters.limit);
  const page = Math.min(filters.page, totalPages || 1);
  const pageBatches = page === filters.page ? requestedBatches : await findPage(page);
  const ratings = await getFarmRatingSummaries([...new Set(pageBatches.map((batch) => batch.operatorEmail))]);
  const ratingByFarm = new Map(ratings.map((rating) => [rating._id, rating]));
  const batches = pageBatches.map(({ operatorEmail, ...batch }) => {
    const rating = ratingByFarm.get(operatorEmail);
    return {
      ...batch,
      farmAverageRating: rating?.averageRating ?? null,
      farmReviewCount: rating?.reviewCount ?? 0,
    };
  });
  return { batches, total, page, totalPages };
}

export async function getPublicBatchById(batchId: string) {
  const batch = await Batch.findById(batchId).lean();
  if (!batch) return null;
  const { operatorEmail, ...publicBatch } = batch;
  const [rating] = await getFarmRatingSummaries([operatorEmail]);
  return {
    ...publicBatch,
    farmAverageRating: rating?.averageRating ?? null,
    farmReviewCount: rating?.reviewCount ?? 0,
  };
}

export async function listOperatorBatches(operatorEmail: string, isAdmin: boolean) {
  return Batch.find(isAdmin ? {} : { operatorEmail: operatorEmail.toLowerCase() }).sort({ createdAt: -1 }).lean();
}

export async function createBatch(input: NewBatch) {
  const crop = await Crop.findById(input.cropId).lean();
  if (!crop) throw new HttpError(404, "Crop not found.");
  if (!crop.isActive) throw new HttpError(409, "Inactive crops cannot be used for new batches.");
  return Batch.create({
    ...input,
    cropName: crop.name,
    category: crop.category,
  });
}

export async function updateBatch(id: string, operatorEmail: string, isAdmin: boolean, update: Partial<BatchRecord>) {
  const ownerFilter = { _id: id, ...(isAdmin ? {} : { operatorEmail: operatorEmail.toLowerCase() }) };
  const batch = await Batch.findOne(ownerFilter);
  if (!batch) throw new HttpError(404, "Batch not found.");
  if (batch.status !== "open") throw new HttpError(409, "Only open batches can be edited.");

  const crop = update.cropId ? await Crop.findById(update.cropId).lean() : undefined;
  if (update.cropId && !crop) throw new HttpError(404, "Crop not found.");
  if (crop && !crop.isActive) throw new HttpError(409, "Inactive crops cannot be assigned to batches.");

  const nextTotalKg = update.totalKg ?? batch.totalKg;
  const nextMinOrderKg = update.minOrderKg ?? batch.minOrderKg;
  if (nextMinOrderKg > nextTotalKg) {
    throw new HttpError(409, "Minimum order cannot exceed total capacity.");
  }
  const nextAvailableKg = update.totalKg === undefined
    ? batch.availableKg
    : getAvailableKgAfterCapacityChange(batch.totalKg, batch.availableKg, nextTotalKg);

  const updateFields = { ...update };
  delete updateFields.totalKg;
  const updated = await Batch.findOneAndUpdate(
    {
      ...ownerFilter,
      status: "open",
      ...(update.totalKg === undefined ? {} : {
        totalKg: batch.totalKg,
        availableKg: batch.availableKg,
      }),
    },
    {
      $set: {
        ...updateFields,
        ...(update.totalKg === undefined ? {} : { totalKg: nextTotalKg, availableKg: nextAvailableKg }),
        ...(crop ? {
          cropName: crop.name,
          category: crop.category,
        } : {}),
      },
    },
    { new: true, runValidators: true },
  );
  if (!updated) {
    const stillExists = await Batch.exists(ownerFilter);
    if (!stillExists) throw new HttpError(404, "Batch not found.");
    throw new HttpError(409, "Batch changed while it was being edited. Refresh and try again.");
  }
  return updated;
}

export async function getOrderableBatch(batchId: string, quantityKg: number) {
  const batch = await Batch.findOne({
    _id: batchId,
    status: "open",
    harvestDate: { $gte: startOfUtcDay() },
    availableKg: { $gte: quantityKg },
  }).lean();
  if (!batch || quantityKg < batch.minOrderKg) {
    throw new HttpError(409, "A batch has insufficient stock, is closed, or is below its minimum order.");
  }
  return batch;
}

export async function updateBatchStatus(
  id: string,
  operatorEmail: string,
  status: NonNullable<BatchRecord["status"]>,
) {
  const batch = await Batch.findOne({
    _id: id,
    operatorEmail: operatorEmail.toLowerCase(),
  });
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

  if (status === "cancelled") {
    await Order.updateMany(
      { batchId: batch._id, status: "confirmed" },
      { $set: { status: "cancelled", paymentStatus: "refund_pending" } },
    );
    await Order.updateMany(
      { batchId: batch._id, status: "pending", paymentStatus: "unpaid" },
      { $set: { status: "cancelled" } },
    );
  } else if (status === "dispatched") {
    await Order.updateMany(
      { batchId: batch._id, status: "confirmed" },
      { $set: { status: "dispatched" } },
    );
  } else {
    await Order.updateMany(
      { batchId: batch._id, status: "dispatched" },
      { $set: { status: "delivered" } },
    );
  }
  return batch;
}

export async function deleteBatch(id: string, operatorEmail: string, isAdmin: boolean) {
  const ownerFilter = {
    _id: id,
    ...(isAdmin ? {} : { operatorEmail: operatorEmail.toLowerCase() }),
  };
  const batch = await Batch.findOne(ownerFilter).select("_id").lean();
  if (!batch) throw new HttpError(404, "Batch not found.");
  if (await Order.exists({
    batchId: batch._id,
    $or: [
      { status: { $in: ["confirmed", "dispatched", "delivered"] } },
      { paymentStatus: { $in: ["paid", "refund_pending"] } },
    ],
  })) {
    throw new HttpError(409, "Batches with confirmed or paid orders cannot be deleted.");
  }
  await Order.deleteMany({
    batchId: batch._id,
    status: { $in: ["pending", "failed"] },
    paymentStatus: "unpaid",
  });
  await Batch.deleteOne(ownerFilter);
}

export async function reserveBatchStock(batchId: string, quantityKg: number) {
  const batch = await Batch.findOneAndUpdate(
    {
      _id: batchId,
      status: "open",
      harvestDate: { $gte: startOfUtcDay() },
      availableKg: { $gte: quantityKg },
      minOrderKg: { $lte: quantityKg },
    },
    { $inc: { availableKg: -quantityKg } },
    { new: true },
  );
  if (!batch) throw new HttpError(409, "A batch has insufficient stock, is closed, or is below its minimum order.");
  return batch;
}

export async function restoreBatchStock(batchId: string, quantityKg: number) {
  await Batch.updateOne({ _id: batchId }, { $inc: { availableKg: quantityKg } });
}

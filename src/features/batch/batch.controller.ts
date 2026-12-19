import mongoose from "mongoose";
import { z } from "zod";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { AuthRequest } from "../../auth/roles.ts";
import {
  createBatch, deleteBatch, listAvailableBatches, listOperatorBatches, updateBatch,
  updateBatchStatus,
} from "./batch.service.ts";

const batchFields = z.object({
  crop: z.string().refine(mongoose.isValidObjectId).optional(),
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(80),
  district: z.string().trim().min(1).max(80),
  harvestDate: z.coerce.date(),
  totalKg: z.number().int().min(0).max(10_000_000).optional(),
  pricePerKg: z.number().positive().max(1_000_000),
  availableKg: z.number().int().min(0).max(10_000_000),
  minOrderKg: z.number().int().min(1).max(10_000_000),
  deliveryCharge: z.number().min(0).max(1_000_000).default(0),
  status: z.enum(["open", "dispatched", "delivered", "cancelled"]).optional(),
  emoji: z.string().trim().max(12).default("🌱"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#7ba05b"),
  operator: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(2000),
});

export const batchInput = batchFields.refine((value) => value.availableKg === 0 || value.minOrderKg <= value.availableKg, {
  message: "Minimum order cannot exceed available stock.",
});

const batchUpdate = batchFields.partial()
  .refine((value) => Object.keys(value).length > 0)
  .refine((value) =>
    value.availableKg === undefined ||
    value.minOrderKg === undefined ||
    value.availableKg === 0 ||
    value.minOrderKg <= value.availableKg,
  );

export const getAvailableBatches = asyncRoute(async (_request, response) => {
  response.json(await listAvailableBatches());
});

export const getOperatorBatches = asyncRoute(async (request, response) => {
  const user = (request as AuthRequest).user!;
  response.json(await listOperatorBatches(user.id, user.role === "admin"));
});

export const postBatch = asyncRoute(async (request, response) => {
  const parsed = batchInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Invalid batch details.");
  const user = (request as AuthRequest).user!;
  const { crop: cropId, ...batchData } = parsed.data;
  if (!batchData.totalKg) batchData.totalKg = batchData.availableKg;
  const batch = await createBatch({
    ...batchData,
    status: "open",
    ...(cropId ? { crop: new mongoose.Types.ObjectId(cropId) } : {}),
    operatorId: user.id,
  });
  response.status(201).json(batch);
});

export const patchBatch = asyncRoute(async (request, response) => {
  const parsed = batchUpdate.safeParse(request.body);
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id) || !parsed.success) {
    throw new HttpError(400, "Invalid batch id or update details.");
  }
  const user = (request as AuthRequest).user!;
  const { crop: cropId, ...batchData } = parsed.data;
  if (batchData.status) {
    if (Object.keys(batchData).length > 1 || cropId) {
      throw new HttpError(400, "Update batch status separately from other fields.");
    }
    response.json(await updateBatchStatus(id, user.id, user.role === "admin", batchData.status));
    return;
  }
  const update = { ...batchData, ...(cropId ? { crop: new mongoose.Types.ObjectId(cropId) } : {}) };
  response.json(await updateBatch(id, user.id, user.role === "admin", update));
});

export const removeBatch = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid batch id.");
  const user = (request as AuthRequest).user!;
  await deleteBatch(id, user.id, user.role === "admin");
  response.status(204).end();
});

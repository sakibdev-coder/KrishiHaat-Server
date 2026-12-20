import mongoose from "mongoose";
import { z } from "zod";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { getAuthenticatedUser } from "../../auth/roles.ts";
import {
  createBatch, deleteBatch, getPublicBatchById as findPublicBatchById, listAvailableBatches, listOperatorBatches, updateBatch,
  updateBatchStatus,
} from "./batch.service.ts";

const batchFields = z.object({
  cropId: z.string().refine(mongoose.isValidObjectId),
  title: z.string().trim().min(3).max(160),
  image: z.string().trim().url().max(2048).or(z.literal("")).default(""),
  district: z.string().trim().min(1).max(80),
  harvestDate: z.coerce.date().refine((date) => date.getTime() > Date.now(), "Harvest date must be in the future."),
  totalKg: z.number().int().min(1).max(10_000_000),
  pricePerKg: z.number().positive().max(1_000_000),
  minOrderKg: z.number().int().min(1).max(10_000_000),
  deliveryCharge: z.number().min(0).max(1_000_000).default(0),
  status: z.enum(["open", "dispatched", "delivered", "cancelled"]).optional(),
  description: z.string().trim().min(1).max(2000),
});

export const batchInput = batchFields.refine((value) => value.minOrderKg <= value.totalKg, {
  message: "Minimum order cannot exceed batch capacity.",
});

export const batchUpdateInput = batchFields.partial().refine((value) => Object.keys(value).length > 0);

export const publicBatchQuery = z.object({
  search: z.string().trim().max(100).optional().default(""),
  category: z.enum(["Fruit", "Vegetable", "Rice & Grain", "Fish", "Honey & Dairy", "Spice"]).optional(),
  district: z.string().trim().min(1).max(80).optional(),
  sort: z.enum(["newest", "price-asc", "price-desc", "harvest-date"]).optional().default("harvest-date"),
  page: z.preprocess((value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed)
      ? Math.min(100_000, Math.max(1, Math.floor(parsed)))
      : 1;
  }, z.number().int().min(1).max(100_000)),
  limit: z.coerce.number().int().min(1).max(24).optional().default(9),
  availableOnly: z.enum(["true", "false"]).optional().default("false").transform((value) => value === "true"),
  favorites: z.string().max(5000).optional().transform((value, context) => {
    if (value === undefined) return undefined;
    if (value === "none") return [];
    const ids = value.split(",");
    if (ids.length > 200 || ids.some((id) => !mongoose.isValidObjectId(id))) {
      context.addIssue({ code: "custom", message: "Invalid saved harvest filter." });
      return z.NEVER;
    }
    return ids;
  }),
});

export const getAvailableBatches = asyncRoute(async (request, response) => {
  const parsed = publicBatchQuery.safeParse(request.query);
  if (!parsed.success) throw new HttpError(400, "Invalid harvest search or filter values.");
  response.json(await listAvailableBatches(parsed.data));
});

export const getPublicBatchById = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new HttpError(404, "Batch not found.");
  const batch = await findPublicBatchById(id);
  if (!batch) throw new HttpError(404, "Batch not found.");
  response.json(batch);
});

export const getOperatorBatches = asyncRoute(async (request, response) => {
  const user = getAuthenticatedUser(request);
  response.json(await listOperatorBatches(user.email, user.role === "admin"));
});

export const postBatch = asyncRoute(async (request, response) => {
  const parsed = batchInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Invalid batch details.");
  const user = getAuthenticatedUser(request);
  if (!user.farmName) throw new HttpError(409, "Add a farm name before publishing a batch.");
  const { cropId, ...batchData } = parsed.data;
  const batch = await createBatch({
    ...batchData,
    cropId: new mongoose.Types.ObjectId(cropId),
    availableKg: batchData.totalKg,
    status: "open",
    operatorName: user.name,
    operatorEmail: user.email,
    farmName: user.farmName,
  });
  response.status(201).json(batch);
});

export const patchBatch = asyncRoute(async (request, response) => {
  const parsed = batchUpdateInput.safeParse(request.body);
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id) || !parsed.success) {
    throw new HttpError(400, "Invalid batch id or update details.");
  }
  const user = getAuthenticatedUser(request);
  const { cropId, ...batchData } = parsed.data;
  if (batchData.status) {
    if (Object.keys(batchData).length > 1 || cropId) {
      throw new HttpError(400, "Update batch status separately from other fields.");
    }
    if (user.role !== "operator") throw new HttpError(403, "Only the owning operator can change batch status.");
    response.json(await updateBatchStatus(id, user.email, batchData.status));
    return;
  }
  const update = {
    ...batchData,
    ...(cropId ? { cropId: new mongoose.Types.ObjectId(cropId) } : {}),
  };
  response.json(await updateBatch(id, user.email, user.role === "admin", update));
});

export const removeBatch = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid batch id.");
  const user = getAuthenticatedUser(request);
  await deleteBatch(id, user.email, user.role === "admin");
  response.status(204).end();
});

import { z } from "zod";
import mongoose from "mongoose";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { AuthRequest } from "../../auth/roles.ts";
import { createCrop, deleteCrop, listCrops, updateCrop } from "./crop.service.ts";

const cropFields = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(80),
  variety: z.string().trim().max(80).optional(),
  season: z.string().trim().max(80).optional(),
  districts: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  description: z.string().trim().min(1).max(1000),
  emoji: z.string().trim().max(12).default("🌱"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#7ba05b"),
});
const cropInput = cropFields;
const cropUpdate = cropFields.partial().refine((value) => Object.keys(value).length > 0);

export const getCrops = asyncRoute(async (_request, response) => {
  response.json(await listCrops());
});

export const postCrop = asyncRoute(async (request, response) => {
  const parsed = cropInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Invalid crop details.");
  const user = (request as AuthRequest).user!;
  const crop = await createCrop({ ...parsed.data, createdBy: user.id });
  response.status(201).json(crop);
});

export const removeCrop = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid crop id.");
  const user = (request as AuthRequest).user!;
  await deleteCrop(id, user.id, user.role === "admin");
  response.status(204).end();
});

export const patchCrop = asyncRoute(async (request, response) => {
  const id = request.params.id;
  const parsed = cropUpdate.safeParse(request.body);
  if (typeof id !== "string" || !mongoose.isValidObjectId(id) || !parsed.success) {
    throw new HttpError(400, "Invalid crop id or update details.");
  }
  const user = (request as AuthRequest).user!;
  response.json(await updateCrop(id, user.id, user.role === "admin", parsed.data));
});

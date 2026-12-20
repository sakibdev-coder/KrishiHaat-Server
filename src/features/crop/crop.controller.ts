import { z } from "zod";
import mongoose from "mongoose";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import type { AuthRequest } from "../../auth/roles.ts";
import { createCrop, deleteCrop, listCrops, updateCrop } from "./crop.service.ts";
import { cropCategories } from "./crop.model.ts";

const cropFields = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.enum(cropCategories),
  image: z.string().trim().url().max(2048).or(z.literal("")).default(""),
  season: z.string().trim().max(80).default(""),
  description: z.string().trim().min(1).max(500),
  isActive: z.boolean().default(true),
});
export const cropInput = cropFields;
const cropUpdate = cropFields.partial().refine((value) => Object.keys(value).length > 0);

export const getCrops = asyncRoute(async (request, response) => {
  const user = (request as AuthRequest).user;
  response.json(await listCrops(Boolean(user && "role" in user && user.role === "admin")));
});

export const postCrop = asyncRoute(async (request, response) => {
  const parsed = cropInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Invalid crop details.");
  const crop = await createCrop(parsed.data);
  response.status(201).json(crop);
});

export const removeCrop = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid crop id.");
  await deleteCrop(id);
  response.status(204).end();
});

export const patchCrop = asyncRoute(async (request, response) => {
  const id = request.params.id;
  const parsed = cropUpdate.safeParse(request.body);
  if (typeof id !== "string" || !mongoose.isValidObjectId(id) || !parsed.success) {
    throw new HttpError(400, "Invalid crop id or update details.");
  }
  response.json(await updateCrop(id, parsed.data));
});

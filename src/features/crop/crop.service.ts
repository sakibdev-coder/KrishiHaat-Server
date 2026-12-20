import { Crop, type CropRecord } from "./crop.model.ts";
import { Batch } from "../batch/batch.model.ts";
import { HttpError } from "../../common/errors.ts";
import { MongoServerError } from "mongodb";

export async function listCrops(includeInactive = false) {
  return Crop.find(includeInactive ? {} : { isActive: true }).sort({ name: 1 }).lean();
}

export async function createCrop(input: CropRecord) {
  try {
    return await Crop.create(input);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new HttpError(409, "A crop with this name already exists.");
    }
    throw error;
  }
}

export async function updateCrop(id: string, update: Partial<CropRecord>) {
  try {
    const updated = await Crop.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true },
    );
    if (!updated) throw new HttpError(404, "Crop not found.");
    return updated;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new HttpError(409, "A crop with this name already exists.");
    }
    throw error;
  }
}

export async function deleteCrop(id: string) {
  if (await Batch.exists({ cropId: id })) {
    throw new HttpError(409, "Crops linked to existing harvest batches cannot be deleted.");
  }
  const deleted = await Crop.findByIdAndDelete(id);
  if (!deleted) throw new HttpError(404, "Crop not found.");
  return deleted;
}

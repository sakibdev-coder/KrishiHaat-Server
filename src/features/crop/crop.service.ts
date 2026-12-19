import { Crop, type CropRecord } from "./crop.model.ts";
import { Batch } from "../batch/batch.model.ts";
import { HttpError } from "../../common/errors.ts";

export async function listCrops() {
  return Crop.find().sort({ name: 1 }).lean();
}

export async function createCrop(input: CropRecord) {
  return Crop.create(input);
}

export async function updateCrop(id: string, userId: string, isAdmin: boolean, update: Partial<CropRecord>) {
  const updated = await Crop.findOneAndUpdate(
    { _id: id, ...(isAdmin ? {} : { createdBy: userId }) },
    { $set: update },
    { new: true, runValidators: true },
  );
  if (!updated) throw new HttpError(404, "Crop not found.");
  return updated;
}

export async function deleteCrop(id: string, userId: string, isAdmin: boolean) {
  if (await Batch.exists({ crop: id })) {
    throw new HttpError(409, "Crops linked to existing harvest batches cannot be deleted.");
  }
  const deleted = await Crop.findOneAndDelete({ _id: id, ...(isAdmin ? {} : { createdBy: userId }) });
  if (!deleted) throw new HttpError(404, "Crop not found.");
  return deleted;
}

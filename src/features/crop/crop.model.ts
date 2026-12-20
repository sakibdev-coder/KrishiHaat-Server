import mongoose from "mongoose";

export const cropCategories = [
  "Fruit",
  "Vegetable",
  "Rice & Grain",
  "Fish",
  "Honey & Dairy",
  "Spice",
] as const;

export type CropCategory = typeof cropCategories[number];

export interface CropRecord {
  name: string;
  category: CropCategory;
  image: string;
  season: string;
  description: string;
  isActive: boolean;
}

const cropSchema = new mongoose.Schema<CropRecord>({
  name: { type: String, required: true, trim: true, unique: true },
  category: { type: String, required: true, enum: cropCategories },
  image: { type: String, trim: true, default: "" },
  season: { type: String, trim: true, default: "" },
  description: { type: String, required: true, trim: true },
  isActive: { type: Boolean, required: true, default: true, index: true },
}, { timestamps: true, collection: "crops" });

export const Crop = mongoose.models.Crop ?? mongoose.model<CropRecord>("Crop", cropSchema);

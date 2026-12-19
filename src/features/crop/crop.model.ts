import mongoose, { type Types } from "mongoose";

export interface CropRecord {
  name: string;
  category: string;
  variety?: string;
  season?: string;
  districts: string[];
  description: string;
  emoji: string;
  color: string;
  createdBy: string;
}

const cropSchema = new mongoose.Schema<CropRecord>({
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  variety: { type: String, trim: true },
  season: { type: String, trim: true },
  districts: { type: [String], default: [] },
  description: { type: String, required: true, trim: true },
  emoji: { type: String, default: "🌱" },
  color: { type: String, default: "#7ba05b" },
  createdBy: { type: String, required: true },
}, { timestamps: true });

export const Crop = mongoose.models.Crop ?? mongoose.model<CropRecord>("Crop", cropSchema);
export type CropId = Types.ObjectId;

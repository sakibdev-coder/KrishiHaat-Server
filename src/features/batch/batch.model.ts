import mongoose, { type Types } from "mongoose";

export interface BatchRecord {
  cropId: Types.ObjectId;
  category: string;
  cropName: string;
  title: string;
  description: string;
  image: string;
  district: string;
  harvestDate: Date;
  totalKg: number;
  pricePerKg: number;
  availableKg: number;
  minOrderKg: number;
  deliveryCharge?: number;
  status?: "open" | "dispatched" | "delivered" | "cancelled";
  operatorName: string;
  operatorEmail: string;
  farmName: string;
}

const batchSchema = new mongoose.Schema<BatchRecord>({
  cropId: { type: mongoose.Schema.Types.ObjectId, ref: "Crop", required: true, index: true },
  category: { type: String, required: true, trim: true },
  cropName: { type: String, required: true, trim: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  image: { type: String, trim: true, default: "" },
  district: { type: String, required: true, trim: true },
  harvestDate: { type: Date, required: true },
  totalKg: { type: Number, required: true, min: 1 },
  pricePerKg: { type: Number, required: true, min: 1 },
  availableKg: { type: Number, required: true, min: 0 },
  minOrderKg: { type: Number, required: true, min: 1 },
  deliveryCharge: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ["open", "dispatched", "delivered", "cancelled"], default: "open" },
  operatorName: { type: String, required: true, trim: true },
  operatorEmail: { type: String, required: true, trim: true, lowercase: true },
  farmName: { type: String, required: true, trim: true },
}, { timestamps: true, collection: "batches" });

export const Batch = mongoose.models.Batch ?? mongoose.model<BatchRecord>("Batch", batchSchema);

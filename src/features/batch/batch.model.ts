import mongoose, { type Types } from "mongoose";

export interface BatchRecord {
  crop?: Types.ObjectId;
  name: string;
  category: string;
  district: string;
  harvestDate: Date;
  totalKg?: number;
  pricePerKg: number;
  availableKg: number;
  minOrderKg: number;
  deliveryCharge?: number;
  status?: "open" | "dispatched" | "delivered" | "cancelled";
  emoji: string;
  color: string;
  operator: string;
  operatorId?: string;
  description: string;
}

const batchSchema = new mongoose.Schema<BatchRecord>({
  crop: { type: mongoose.Schema.Types.ObjectId, ref: "Crop" },
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  district: { type: String, required: true, trim: true },
  harvestDate: { type: Date, required: true },
  totalKg: { type: Number, min: 0 },
  pricePerKg: { type: Number, required: true, min: 1 },
  availableKg: { type: Number, required: true, min: 0 },
  minOrderKg: { type: Number, required: true, min: 1 },
  deliveryCharge: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ["open", "dispatched", "delivered", "cancelled"], default: "open" },
  emoji: { type: String, default: "🌱" },
  color: { type: String, default: "#7ba05b" },
  operator: { type: String, required: true, trim: true },
  operatorId: { type: String, index: true },
  description: { type: String, required: true, trim: true },
}, { timestamps: true, collection: "products" });

export const Batch = mongoose.models.Batch ?? mongoose.model<BatchRecord>("Batch", batchSchema);

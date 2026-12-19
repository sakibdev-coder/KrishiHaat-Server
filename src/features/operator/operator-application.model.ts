import mongoose from "mongoose";

export interface OperatorApplicationRecord {
  userId: string;
  email: string;
  cooperativeName: string;
  district: string;
  phone: string;
  note: string;
  status: "pending" | "verified" | "rejected";
}

const operatorApplicationSchema = new mongoose.Schema<OperatorApplicationRecord>({
  userId: { type: String, required: true, unique: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  cooperativeName: { type: String, required: true, trim: true },
  district: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  note: { type: String, required: true, trim: true },
  status: { type: String, enum: ["pending", "verified", "rejected"], default: "pending", index: true },
}, { timestamps: true });

export const OperatorApplication = mongoose.models.OperatorApplication ??
  mongoose.model<OperatorApplicationRecord>("OperatorApplication", operatorApplicationSchema);

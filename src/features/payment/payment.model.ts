import mongoose, { type Types } from "mongoose";

export interface PaymentRecord {
  order: Types.ObjectId;
  transactionId: string;
  amount: number;
  currency: string;
  status: "initiated" | "paid" | "failed";
  gatewayUrl?: string;
  validationId?: string;
  validatedAt?: Date;
}

const paymentSchema = new mongoose.Schema<PaymentRecord>({
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
  transactionId: { type: String, required: true, unique: true },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, required: true, enum: ["BDT"], default: "BDT" },
  status: { type: String, required: true, enum: ["initiated", "paid", "failed"], default: "initiated" },
  gatewayUrl: { type: String },
  validationId: { type: String },
  validatedAt: { type: Date },
}, { timestamps: true });

export const Payment = mongoose.models.Payment ?? mongoose.model<PaymentRecord>("Payment", paymentSchema);

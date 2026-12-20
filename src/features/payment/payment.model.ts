import mongoose, { type Types } from "mongoose";

export interface PaymentRecord {
  orderId: Types.ObjectId;
  batchId: Types.ObjectId;
  tranId: string;
  valId?: string;
  amount: number;
  currency: "BDT";
  status: "VALID" | "FAILED" | "CANCELLED";
  cardType?: string;
  buyerEmail: string;
  operatorEmail: string;
  cropName: string;
}

const paymentSchema = new mongoose.Schema<PaymentRecord>({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
  tranId: { type: String, required: true, trim: true, unique: true, sparse: true },
  valId: { type: String, trim: true },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, required: true, enum: ["BDT"], default: "BDT" },
  status: { type: String, required: true, enum: ["VALID", "FAILED", "CANCELLED"] },
  cardType: { type: String, trim: true },
  buyerEmail: { type: String, required: true, trim: true, lowercase: true },
  operatorEmail: { type: String, required: true, trim: true, lowercase: true },
  cropName: { type: String, required: true, trim: true },
}, { timestamps: { createdAt: true, updatedAt: false }, collection: "payments" });

export const Payment = mongoose.models.Payment ?? mongoose.model<PaymentRecord>("Payment", paymentSchema);

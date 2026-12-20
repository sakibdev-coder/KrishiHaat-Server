import mongoose, { type Types } from "mongoose";

export interface OrderRecord {
  batchId: Types.ObjectId;
  batchTitle: string;
  cropName: string;
  image: string;
  harvestDate: Date;
  operatorEmail: string;
  farmName: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  deliveryAddress: string;
  deliveryDistrict: string;
  quantityKg: number;
  pricePerKg: number;
  deliveryCharge: number;
  totalAmount: number;
  status: "pending" | "confirmed" | "dispatched" | "delivered" | "failed" | "cancelled";
  paymentStatus: "unpaid" | "paid" | "refund_pending";
  tranId?: string;
}

const orderSchema = new mongoose.Schema<OrderRecord>({
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
  batchTitle: { type: String, required: true, trim: true },
  cropName: { type: String, required: true, trim: true },
  image: { type: String, trim: true, default: "" },
  harvestDate: { type: Date, required: true },
  operatorEmail: { type: String, required: true, trim: true, lowercase: true },
  farmName: { type: String, required: true, trim: true },
  buyerName: { type: String, required: true, trim: true },
  buyerEmail: { type: String, required: true, trim: true, lowercase: true },
  buyerPhone: { type: String, required: true, trim: true },
  deliveryAddress: { type: String, required: true, trim: true },
  deliveryDistrict: { type: String, required: true, trim: true },
  quantityKg: { type: Number, required: true, min: 1 },
  pricePerKg: { type: Number, required: true, min: 1 },
  deliveryCharge: { type: Number, required: true, min: 0, default: 0 },
  totalAmount: { type: Number, required: true, min: 1 },
  status: {
    type: String,
    enum: ["pending", "confirmed", "dispatched", "delivered", "failed", "cancelled"],
    default: "pending",
  },
  paymentStatus: {
    type: String,
    enum: ["unpaid", "paid", "refund_pending"],
    default: "unpaid",
  },
  tranId: { type: String, trim: true, unique: true, sparse: true },
}, { timestamps: true, collection: "orders" });

export const Order = mongoose.models.Order ?? mongoose.model<OrderRecord>("Order", orderSchema);

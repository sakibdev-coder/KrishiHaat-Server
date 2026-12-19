import mongoose, { type Types } from "mongoose";

export interface OrderItemRecord {
  product: Types.ObjectId;
  name: string;
  quantityKg: number;
  pricePerKg: number;
}

export interface OrderRecord {
  buyer: { name: string; email: string; phone: string };
  deliveryAddress: string;
  items: OrderItemRecord[];
  deliveryCharge: number;
  totalAmount: number;
  status: "pending" | "dispatched" | "delivered" | "cancelled";
  paymentStatus: "unpaid" | "initiated" | "paid" | "failed" | "cancelled" | "refund_pending";
  userId?: string;
}

const orderSchema = new mongoose.Schema<OrderRecord>({
  buyer: {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
  },
  deliveryAddress: { type: String, required: true, trim: true },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Batch", required: true },
    name: { type: String, required: true },
    quantityKg: { type: Number, required: true, min: 1 },
    pricePerKg: { type: Number, required: true, min: 1 },
  }],
  deliveryCharge: { type: Number, required: true, min: 0, default: 0 },
  totalAmount: { type: Number, required: true, min: 1 },
  status: {
    type: String,
    enum: ["pending", "dispatched", "delivered", "cancelled"],
    default: "pending",
  },
  paymentStatus: {
    type: String,
    enum: ["unpaid", "initiated", "paid", "failed", "cancelled", "refund_pending"],
    default: "unpaid",
  },
  userId: { type: String, index: true },
}, { timestamps: true });

export const Order = mongoose.models.Order ?? mongoose.model<OrderRecord>("Order", orderSchema);

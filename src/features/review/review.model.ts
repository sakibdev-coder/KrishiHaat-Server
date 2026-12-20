import mongoose, { type Types } from "mongoose";

export interface ReviewRecord {
  orderId: Types.ObjectId;
  batchId: Types.ObjectId;
  operatorEmail: string;
  rating: number;
  comment: string;
}

const reviewSchema = new mongoose.Schema<ReviewRecord>({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: "Batch", required: true, index: true },
  operatorEmail: { type: String, required: true, trim: true, lowercase: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  comment: { type: String, required: true, trim: true, minlength: 3, maxlength: 500 },
}, { timestamps: true, collection: "reviews" });

export const Review = mongoose.models.Review ?? mongoose.model<ReviewRecord>("Review", reviewSchema);

import mongoose from "mongoose";

export interface ChatTurn {
  role: "user" | "model";
  text: string;
}

export interface AiConversationRecord {
  userId: string;
  messages: ChatTurn[];
}

const aiConversationSchema = new mongoose.Schema<AiConversationRecord>({
  userId: { type: String, required: true, index: true },
  messages: [{
    role: { type: String, enum: ["user", "model"], required: true },
    text: { type: String, required: true, maxlength: 4000 },
  }],
}, { timestamps: true });

aiConversationSchema.index({ updatedAt: -1 });

export const AiConversation = mongoose.models.AiConversation ??
  mongoose.model<AiConversationRecord>("AiConversation", aiConversationSchema);

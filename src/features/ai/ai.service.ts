import { GoogleGenAI } from "@google/genai";
import { env } from "../../config/env.ts";
import { HttpError } from "../../common/errors.ts";
import { AiConversation, type ChatTurn } from "./ai-conversation.model.ts";

type Message = { role: "user" | "model"; text: string };

export async function generateChatReply(message: string, history: Message[]) {
  if (!env.GEMINI_API_KEY) throw new HttpError(503, "AI chat is not configured.");
  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY! });
  const result = await ai.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: [
      ...history.map(({ role, text }) => ({ role, parts: [{ text }] })),
      { role: "user", parts: [{ text: message }] },
    ],
    config: {
      maxOutputTokens: 512,
      systemInstruction: "You are KrishiHaat's agricultural marketplace assistant. Give concise, practical agriculture and marketplace guidance. Do not claim to diagnose crop disease or guarantee market prices.",
    },
  });
  const text = result.text?.trim();
  if (!text) throw new HttpError(502, "AI assistant returned no response.");
  return text;
}

export async function chatWithAssistant(userId: string, message: string, conversationId?: string) {
  let conversation = conversationId
    ? await AiConversation.findOne({ _id: conversationId, userId })
    : null;
  if (conversationId && !conversation) throw new HttpError(404, "Chat conversation not found.");

  const history: ChatTurn[] = conversation?.messages.slice(-12) ?? [];
  const reply = await generateChatReply(message, history);
  if (!conversation) conversation = new AiConversation({ userId, messages: [] });
  conversation.messages.push({ role: "user", text: message }, { role: "model", text: reply });
  conversation.messages = conversation.messages.slice(-24);
  await conversation.save();
  return { reply, conversationId: conversation.id };
}

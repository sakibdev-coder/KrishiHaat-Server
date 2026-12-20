import { z } from "zod";
import { env } from "../../config/env.ts";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { chatWithAssistant, generateCropTips } from "./ai.service.ts";

const chatInput = z.object({
  message: z.string().trim().min(1).max(4000),
  history: z.array(z.object({
    role: z.enum(["user", "model"]),
    text: z.string().max(4000),
  })).max(12).default([]),
});

export const postChat = asyncRoute(async (request, response) => {
  const parsed = chatInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Provide a message and valid conversation history.");
  if (!env.GEMINI_API_KEY) throw new HttpError(503, "AI chat is not configured.");

  response.json(await chatWithAssistant(parsed.data.message, parsed.data.history));
});

export const postCropTips = asyncRoute(async (request, response) => {
  const batchId = request.params.batchId;
  if (typeof batchId !== "string") throw new HttpError(404, "Harvest batch not found.");
  response.json({ tips: await generateCropTips(batchId) });
});

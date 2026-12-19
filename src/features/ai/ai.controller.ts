import { z } from "zod";
import { env } from "../../config/env.ts";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { AuthRequest } from "../../auth/roles.ts";
import { chatWithAssistant } from "./ai.service.ts";

const chatInput = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().optional(),
});

export const postChat = asyncRoute(async (request, response) => {
  const parsed = chatInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Provide a message and a valid optional conversation id.");
  if (!env.GEMINI_API_KEY) throw new HttpError(503, "AI chat is not configured.");

  const user = (request as AuthRequest).user!;
  response.json(await chatWithAssistant(user.id, parsed.data.message, parsed.data.conversationId));
});

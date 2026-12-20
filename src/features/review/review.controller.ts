import { z } from "zod";
import { getAuthenticatedUser } from "../../auth/roles.ts";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { saveBuyerReview } from "./review.service.ts";

export const reviewInput = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(3).max(500),
});

export const postOrderReview = asyncRoute(async (request, response) => {
  const orderId = request.params.id;
  const parsed = reviewInput.safeParse(request.body);
  if (typeof orderId !== "string" || !parsed.success) {
    throw new HttpError(400, "Provide a rating from 1 to 5 and a review of 3 to 500 characters.");
  }
  const user = getAuthenticatedUser(request);
  response.status(201).json(await saveBuyerReview(orderId, user.email, parsed.data));
});

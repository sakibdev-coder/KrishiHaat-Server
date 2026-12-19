import { z } from "zod";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { AuthRequest } from "../../auth/roles.ts";
import { env } from "../../config/env.ts";
import { initiatePayment, acknowledgeUnverifiedCallback, validateSuccessfulCallback } from "./payment.service.ts";

const initiationInput = z.object({ orderId: z.string().min(1) });

export const postPaymentInitiation = asyncRoute(async (request, response) => {
  const parsed = initiationInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "A valid orderId is required.");
  response.status(201).json(await initiatePayment(parsed.data.orderId, (request as AuthRequest).user!.id));
});

export const postPaymentSuccess = asyncRoute(async (request, response) => {
  const result = await validateSuccessfulCallback(request.body as Record<string, unknown>);
  if (request.path.endsWith("/ipn")) {
    response.json(result);
    return;
  }
  response.redirect(303, `${env.WEB_ORIGIN}/payment/success?orderId=${encodeURIComponent(result.orderId)}`);
});

export const postPaymentUnverified = asyncRoute(async (request, response) => {
  await acknowledgeUnverifiedCallback(request.body as Record<string, unknown>);
  response.redirect(303, `${env.WEB_ORIGIN}/payment/failed`);
});

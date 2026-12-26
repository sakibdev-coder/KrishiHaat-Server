import { z } from "zod";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { getAuthenticatedUser } from "../../auth/roles.ts";
import { env } from "../../config/env.ts";
import { Order } from "../order/order.model.ts";
import {
  initiatePayment, listBuyerPayments, recordPaymentOutcome, validateSuccessfulCallback,
} from "./payment.service.ts";

const initiationInput = z.object({ orderId: z.string().min(1) });

export const postPaymentInitiation = asyncRoute(async (request, response) => {
  const parsed = initiationInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "A valid orderId is required.");
  response.status(201).json(await initiatePayment(parsed.data.orderId, getAuthenticatedUser(request).email));
});

export const getBuyerPayments = asyncRoute(async (request, response) => {
  response.json(await listBuyerPayments(getAuthenticatedUser(request).email));
});

export const postPaymentSuccess = asyncRoute(async (request, response) => {
  const result = await validateSuccessfulCallback(request.body as Record<string, unknown>);
  if (request.path.endsWith("/ipn")) {
    response.json(result);
    return;
  }
  const order = await Order.findById(result.orderId).select("status paymentStatus").lean();
  const refundQuery = order?.status === "cancelled" && order.paymentStatus === "refund_pending"
    ? "&refund=sold-out"
    : "";
  response.redirect(
    303,
    `${env.WEB_ORIGIN}/payment/success?orderId=${encodeURIComponent(result.orderId)}${refundQuery}`,
  );
});

export const postPaymentUnverified = asyncRoute(async (request, response) => {
  const outcome = request.path.endsWith("/cancel") ? "CANCELLED" : "FAILED";
  const result = await recordPaymentOutcome(request.body as Record<string, unknown>, outcome);
  if (result.status === "VALID") {
    response.redirect(303, `${env.WEB_ORIGIN}/payment/success?orderId=${encodeURIComponent(result.orderId)}`);
    return;
  }
  const resultPage = outcome === "CANCELLED" ? "cancel" : "fail";
  response.redirect(
    303,
    `${env.WEB_ORIGIN}/payment/${resultPage}?batchId=${encodeURIComponent(result.batchId)}`,
  );
});

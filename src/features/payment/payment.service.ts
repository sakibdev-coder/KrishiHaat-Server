import { randomBytes } from "node:crypto";
import { env } from "../../config/env.ts";
import { HttpError } from "../../common/errors.ts";
import { restoreBatchStock } from "../batch/batch.service.ts";
import { Order } from "../order/order.model.ts";
import type { OrderItemRecord } from "../order/order.model.ts";
import { getOrderForPayment } from "../order/order.service.ts";
import { Payment } from "./payment.model.ts";

type GatewayResponse = { status?: string; GatewayPageURL?: string; failedreason?: string };
type ValidationResponse = {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
};

function assertGatewayConfigured() {
  if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASSWORD) {
    throw new HttpError(503, "Online payment is not configured.");
  }
}

function gatewayHost() {
  return env.SSLCOMMERZ_MODE === "production"
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";
}

async function postForm(url: string, values: Record<string, string>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(values),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new HttpError(502, "Payment provider could not be reached.");
  return response.json() as Promise<GatewayResponse>;
}

export async function initiatePayment(orderId: string, userId: string) {
  assertGatewayConfigured();
  const order = await getOrderForPayment(orderId);
  if (order.userId !== userId) throw new HttpError(403, "This order belongs to another account.");
  if (order.paymentStatus === "paid") throw new HttpError(409, "Order is already paid.");

  const transactionId = `kh${randomBytes(12).toString("hex")}`;
  const payment = await Payment.create({
    order: order._id,
    transactionId,
    amount: order.totalAmount,
    currency: "BDT",
    status: "initiated",
  });
  await Order.updateOne({ _id: order._id }, { $set: { paymentStatus: "initiated" } });

  try {
    const root = env.API_BASE_URL.replace(/\/+$/, "");
    const reply = await postForm(`${gatewayHost()}/gwprocess/v4/api.php`, {
      store_id: env.SSLCOMMERZ_STORE_ID!,
      store_passwd: env.SSLCOMMERZ_STORE_PASSWORD!,
      total_amount: order.totalAmount.toFixed(2),
      currency: "BDT",
      tran_id: transactionId,
      success_url: `${root}/api/payments/callback/success`,
      fail_url: `${root}/api/payments/callback/fail`,
      cancel_url: `${root}/api/payments/callback/cancel`,
      ipn_url: `${root}/api/payments/callback/ipn`,
      cus_name: order.buyer.name,
      cus_email: order.buyer.email,
      cus_phone: order.buyer.phone,
      cus_add1: order.deliveryAddress.slice(0, 100),
      cus_city: "Bangladesh",
      cus_country: "Bangladesh",
      shipping_method: "NO",
      product_name: order.items.map((item: OrderItemRecord) => item.name).join(", ").slice(0, 200),
      product_category: "Agricultural produce",
      product_profile: "general",
    });

    if (reply.status !== "SUCCESS" || !reply.GatewayPageURL) {
      throw new HttpError(502, "Payment provider did not create a checkout session.");
    }

    const checkout = new URL(reply.GatewayPageURL);
    if (checkout.protocol !== "https:" || !["securepay.sslcommerz.com", "sandbox.sslcommerz.com"].includes(checkout.hostname)) {
      throw new HttpError(502, "Payment provider returned an invalid checkout address.");
    }
    payment.gatewayUrl = checkout.toString();
    await payment.save();
    return { paymentId: payment.id, transactionId, checkoutUrl: payment.gatewayUrl, amount: order.totalAmount, currency: "BDT" };
  } catch (error) {
    await Payment.updateOne({ _id: payment._id, status: "initiated" }, { $set: { status: "failed" } });
    const cancelledOrder = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: "initiated", status: "pending" },
      { $set: { paymentStatus: "failed", status: "cancelled" } },
      { new: true },
    );
    if (cancelledOrder) {
      await Promise.all(cancelledOrder.items.map((item: OrderItemRecord) =>
        restoreBatchStock(String(item.product), item.quantityKg)));
    }
    throw error;
  }
}

async function verifyProviderPayment(validationId: string) {
  assertGatewayConfigured();
  const url = new URL("/validator/api/validationserverAPI.php", gatewayHost());
  url.search = new URLSearchParams({
    val_id: validationId,
    store_id: env.SSLCOMMERZ_STORE_ID!,
    store_passwd: env.SSLCOMMERZ_STORE_PASSWORD!,
    format: "json",
  }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new HttpError(502, "Could not verify payment with the provider.");
  return response.json() as Promise<ValidationResponse>;
}

export async function validateSuccessfulCallback(payload: Record<string, unknown>) {
  const transactionId = typeof payload.tran_id === "string" ? payload.tran_id : "";
  const validationId = typeof payload.val_id === "string" ? payload.val_id : "";
  if (!transactionId || !validationId) throw new HttpError(400, "Payment callback is missing validation details.");

  const payment = await Payment.findOne({ transactionId });
  if (!payment) throw new HttpError(404, "Payment transaction not found.");
  if (payment.status === "paid") return { orderId: String(payment.order), status: "paid" as const };

  const verified = await verifyProviderPayment(validationId);
  const isValid = ["VALID", "VALIDATED"].includes((verified.status ?? "").toUpperCase());
  const amount = Number(verified.amount);
  if (
    !isValid ||
    verified.tran_id !== payment.transactionId ||
    verified.val_id !== validationId ||
    !Number.isFinite(amount) ||
    Math.abs(amount - payment.amount) >= 0.01 ||
    verified.currency?.toUpperCase() !== payment.currency
  ) {
    throw new HttpError(400, "Payment could not be verified.");
  }

  const paid = await Payment.findOneAndUpdate(
    { _id: payment._id, status: "initiated" },
    { $set: { status: "paid", validationId, validatedAt: new Date() } },
    { new: true },
  );
  if (paid) {
    await Order.updateOne(
      { _id: paid.order, paymentStatus: "initiated" },
      { $set: { paymentStatus: "paid" } },
    );
  }
  const latest = paid ?? await Payment.findById(payment._id);
  if (latest?.status !== "paid") throw new HttpError(409, "Payment state changed before it could be confirmed.");
  return { orderId: String(payment.order), status: "paid" as const };
}

export async function acknowledgeUnverifiedCallback(payload: Record<string, unknown>) {
  const transactionId = typeof payload.tran_id === "string" ? payload.tran_id : "";
  if (!transactionId) throw new HttpError(400, "Payment callback is missing a transaction id.");
  const payment = await Payment.findOne({ transactionId }).select("_id");
  if (!payment) throw new HttpError(404, "Payment transaction not found.");
  return { transactionId, status: "awaiting_verified_result" as const };
}

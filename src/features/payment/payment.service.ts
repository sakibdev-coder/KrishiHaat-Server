import { randomBytes } from "node:crypto";
import type { HydratedDocument } from "mongoose";
import { MongoServerError } from "mongodb";
import { env } from "../../config/env.ts";
import { HttpError } from "../../common/errors.ts";
import { reserveBatchStock, restoreBatchStock } from "../batch/batch.service.ts";
import { Order, type OrderRecord } from "../order/order.model.ts";
import { getOrderForPayment } from "../order/order.service.ts";
import { Payment, type PaymentRecord } from "./payment.model.ts";

type GatewayResponse = { status?: string; GatewayPageURL?: string; failedreason?: string };
export type ValidationResponse = {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
  card_type?: string;
};
type OrderDocument = HydratedDocument<OrderRecord>;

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

function paymentFields(
  order: OrderDocument,
  status: PaymentRecord["status"],
  transactionId: string,
  extra: { valId?: string; cardType?: string } = {},
): PaymentRecord {
  return {
    orderId: order._id,
    batchId: order.batchId,
    tranId: transactionId,
    amount: order.totalAmount,
    currency: "BDT",
    status,
    buyerEmail: order.buyerEmail,
    operatorEmail: order.operatorEmail,
    cropName: order.cropName,
    ...extra,
  };
}

async function recordPayment(
  order: OrderDocument,
  status: PaymentRecord["status"],
  transactionId: string,
  extra: { valId?: string; cardType?: string } = {},
) {
  const fields = paymentFields(order, status, transactionId, extra);
  const filter = status === "VALID"
    ? { tranId: fields.tranId }
    : { tranId: fields.tranId, status: { $ne: "VALID" } };
  try {
    const saved = await Payment.findOneAndUpdate(
      filter,
      { $set: fields },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
    if (!saved) throw new HttpError(500, "Payment record could not be saved.");
    return saved;
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    const existing = await Payment.findOne({ tranId: fields.tranId });
    if (!existing) throw error;
    if (status === "VALID" && existing.status !== "VALID") {
      const updated = await Payment.findOneAndUpdate(
        { _id: existing._id, status: { $ne: "VALID" } },
        { $set: fields },
        { new: true },
      );
      if (updated) return updated;
      const latest = await Payment.findById(existing._id);
      if (!latest) throw new HttpError(404, "Payment record no longer exists.");
      return latest;
    }
    return existing;
  }
}

export async function initiatePayment(orderId: string, buyerEmail: string) {
  assertGatewayConfigured();
  const order = await getOrderForPayment(orderId);
  if (order.buyerEmail !== buyerEmail.toLowerCase()) throw new HttpError(403, "This order belongs to another account.");

  const transactionId = `kh${randomBytes(12).toString("hex")}`;
  const linkedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      buyerEmail: buyerEmail.toLowerCase(),
      paymentStatus: "unpaid",
      $or: [
        { status: "pending", tranId: { $exists: false } },
        { status: "failed" },
      ],
    },
    { $set: { tranId: transactionId, status: "pending" } },
    { new: true },
  );
  if (!linkedOrder) throw new HttpError(409, "This order is already being paid or is no longer available.");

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
      cus_name: order.buyerName,
      cus_email: order.buyerEmail,
      cus_phone: order.buyerPhone,
      cus_add1: order.deliveryAddress.slice(0, 100),
      cus_city: order.deliveryDistrict,
      cus_postcode: "1000",
      cus_country: "Bangladesh",
      shipping_method: "NO",
      product_name: order.batchTitle.slice(0, 200),
      product_category: "Agricultural produce",
      product_profile: "general",
    });

    if (reply.status !== "SUCCESS" || !reply.GatewayPageURL) {
      console.error("SSLCommerz session initiation failed:", {
        status: reply.status ?? "unknown",
        failedreason: reply.failedreason ?? "none",
      });
      throw new HttpError(
        502,
        reply.failedreason
          ? `Payment provider rejected checkout: ${reply.failedreason}`
          : "Payment provider did not create a checkout session.",
      );
    }

    const checkout = new URL(reply.GatewayPageURL);
    if (checkout.protocol !== "https:" || !["securepay.sslcommerz.com", "sandbox.sslcommerz.com"].includes(checkout.hostname)) {
      throw new HttpError(502, "Payment provider returned an invalid checkout address.");
    }
    return { transactionId, checkoutUrl: checkout.toString(), amount: order.totalAmount, currency: "BDT" };
  } catch (error) {
    await Order.findOneAndUpdate(
      { _id: linkedOrder._id, tranId: transactionId, status: "pending", paymentStatus: "unpaid" },
      { $set: { status: "failed" } },
    );
    const failedOrder = await Order.findById(linkedOrder._id);
    if (failedOrder) await recordPayment(failedOrder, "FAILED", transactionId);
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
  const result: unknown = await response.json();
  if (typeof result !== "object" || result === null || Array.isArray(result)) {
    throw new HttpError(502, "Payment provider returned an invalid validation response.");
  }
  const fields = result as Record<string, unknown>;
  const rawAmount = fields.amount ?? fields.currency_amount;
  const rawCurrency = fields.currency ?? fields.currency_type;
  return {
    status: typeof fields.status === "string" ? fields.status : undefined,
    tran_id: typeof fields.tran_id === "string" ? fields.tran_id : undefined,
    val_id: typeof fields.val_id === "string" ? fields.val_id : undefined,
    amount: typeof rawAmount === "string"
      ? rawAmount
      : typeof rawAmount === "number" && Number.isFinite(rawAmount)
        ? String(rawAmount)
        : undefined,
    currency: typeof rawCurrency === "string" ? rawCurrency : undefined,
    card_type: typeof fields.card_type === "string" ? fields.card_type : undefined,
  } satisfies ValidationResponse;
}

export function isSuccessfulValidationResponse(
  verified: ValidationResponse,
  orderTotal: number,
  transactionId: string,
  validationId: string,
) {
  const amount = Number(verified.amount);
  return ["VALID", "VALIDATED"].includes((verified.status ?? "").toUpperCase()) &&
    verified.tran_id === transactionId &&
    verified.val_id === validationId &&
    Number.isFinite(amount) &&
    Math.round(amount * 100) === Math.round(orderTotal * 100) &&
    verified.currency?.toUpperCase() === "BDT";
}

export async function validateSuccessfulCallback(payload: Record<string, unknown>) {
  const transactionId = typeof payload.tran_id === "string" ? payload.tran_id : "";
  const validationId = typeof payload.val_id === "string" ? payload.val_id : "";
  if (!transactionId || !validationId) throw new HttpError(400, "Payment callback is missing validation details.");

  const existing = await Payment.findOne({ tranId: transactionId });
  const order = existing
    ? await Order.findById(existing.orderId)
    : await Order.findOne({ tranId: transactionId });
  if (!order) throw new HttpError(404, "Payment order not found.");
  let cardType = existing?.cardType;

  if (existing?.status === "VALID") {
    if (existing.valId !== validationId) throw new HttpError(400, "Payment validation id does not match.");
  } else {
    const verified = await verifyProviderPayment(validationId);
    if (!isSuccessfulValidationResponse(verified, order.totalAmount, transactionId, validationId)) {
      throw new HttpError(400, "Payment could not be verified.");
    }
    cardType = verified.card_type?.trim() || undefined;
  }

  const confirmedPayment = await recordPayment(order, "VALID", transactionId, { valId: validationId, cardType });
  if (confirmedPayment.status !== "VALID" || confirmedPayment.valId !== validationId) {
    throw new HttpError(409, "Payment state changed before it could be confirmed.");
  }

  if (order.paymentStatus === "unpaid" && ["pending", "failed"].includes(order.status)) {
    let stockReserved = false;
    try {
      await reserveBatchStock(String(order.batchId), order.quantityKg);
      stockReserved = true;
      const orderUpdate = await Order.updateOne(
        {
          _id: order._id,
          status: { $in: ["pending", "failed"] },
          paymentStatus: "unpaid",
        },
        { $set: { paymentStatus: "paid", status: "confirmed", tranId: transactionId } },
      );
      if (orderUpdate.modifiedCount === 0) {
        await restoreBatchStock(String(order.batchId), order.quantityKg);
        stockReserved = false;
        await markOrderRefundPending(order, transactionId);
      }
    } catch (error) {
      if (stockReserved) await restoreBatchStock(String(order.batchId), order.quantityKg);
      if (!(error instanceof HttpError) || error.status !== 409) throw error;
      await markOrderRefundPending(order, transactionId);
    }
  } else if (order.paymentStatus === "paid" && order.tranId !== transactionId) {
    await Order.updateOne(
      { _id: order._id, paymentStatus: "paid", tranId: { $ne: transactionId } },
      { $set: { paymentStatus: "refund_pending" } },
    );
  } else if (order.paymentStatus !== "paid") {
    await markOrderRefundPending(order, transactionId);
  }
  return { orderId: String(order._id), status: "VALID" as const };
}

async function markOrderRefundPending(order: OrderDocument, transactionId: string) {
  await Order.updateOne(
    {
      _id: order._id,
      paymentStatus: "unpaid",
      status: { $in: ["pending", "failed", "cancelled"] },
    },
    { $set: { status: "cancelled", paymentStatus: "refund_pending", tranId: transactionId } },
  );
  await Order.updateOne(
    { _id: order._id, paymentStatus: "paid", tranId: { $ne: transactionId } },
    { $set: { paymentStatus: "refund_pending" } },
  );
}

export async function recordPaymentOutcome(
  payload: Record<string, unknown>,
  outcome: "FAILED" | "CANCELLED",
) {
  const transactionId = typeof payload.tran_id === "string" ? payload.tran_id : "";
  if (!transactionId) throw new HttpError(400, "Payment callback is missing a transaction id.");
  const existing = await Payment.findOne({ tranId: transactionId });
  const order = existing
    ? await Order.findById(existing.orderId)
    : await Order.findOne({ tranId: transactionId });
  if (!order) throw new HttpError(404, "Payment order not found.");
  const payment = await recordPayment(order, outcome, transactionId);
  if (payment.status === "VALID") {
    return {
      transactionId,
      orderId: String(order._id),
      batchId: String(order.batchId),
      status: payment.status,
    };
  }

  await Order.updateOne(
    { _id: order._id, tranId: transactionId, paymentStatus: "unpaid", status: "pending" },
    { $set: { status: "failed" } },
  );
  return {
    transactionId,
    orderId: String(order._id),
    batchId: String(order.batchId),
    status: payment.status,
  };
}

export async function listBuyerPayments(buyerEmail: string) {
  return Payment.aggregate([
    { $match: { buyerEmail: buyerEmail.toLowerCase() } },
    { $sort: { createdAt: -1 } },
    { $lookup: { from: "orders", localField: "orderId", foreignField: "_id", as: "order" } },
    { $unwind: { path: "$order", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        orderId: 1,
        batchId: 1,
        batchTitle: "$order.batchTitle",
        tranId: 1,
        valId: 1,
        amount: 1,
        currency: 1,
        status: 1,
        cardType: 1,
        buyerEmail: 1,
        operatorEmail: 1,
        cropName: 1,
        createdAt: 1,
      },
    },
  ]);
}

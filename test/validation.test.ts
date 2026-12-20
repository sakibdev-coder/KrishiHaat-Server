import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { batchInput, batchUpdateInput, publicBatchQuery } from "../dist/features/batch/batch.controller.js";
import { cropInput } from "../dist/features/crop/crop.controller.js";
import { orderInput } from "../dist/features/order/order.controller.js";
import { reviewInput } from "../dist/features/review/review.controller.js";
import { Batch } from "../dist/features/batch/batch.model.js";
import { Crop } from "../dist/features/crop/crop.model.js";
import { Order } from "../dist/features/order/order.model.js";
import { Payment } from "../dist/features/payment/payment.model.js";
import { Review } from "../dist/features/review/review.model.js";
import {
  buildAvailableBatchQuery, getAvailableBatchSort, getAvailableKgAfterCapacityChange, listAvailableBatches,
} from "../dist/features/batch/batch.service.js";
import {
  verifyAdmin, verifyOperator, verifyToken, verifyUser,
} from "../dist/auth/roles.js";
import {
  buildAdminUserAnalyticsPipeline, buildMonthlyRevenuePipeline, isAdminUserRole, isBatchStatus, isPaymentStatus,
} from "../dist/features/admin/admin.service.js";
import { buildOperatorSalesPipeline } from "../dist/features/operator/operator.service.js";
import { buildBuyerOrderStatsPipeline, buildBuyerPurchasesPipeline } from "../dist/features/order/order.service.js";
import { adminRoutes } from "../dist/features/admin/admin.routes.js";
import { operatorDashboardRoutes } from "../dist/features/operator/operator.routes.js";
import { publicBatchRoutes } from "../dist/features/batch/batch.routes.js";
import { orderRoutes } from "../dist/features/order/order.routes.js";
import { paymentRoutes } from "../dist/features/payment/payment.routes.js";
import {
  isSuccessfulValidationResponse, validateSuccessfulCallback,
} from "../dist/features/payment/payment.service.js";
import { formatAvailableHarvestContext, formatCropTipsContext } from "../dist/features/ai/ai.service.js";
import { createPaidOrderInvoice } from "../dist/features/order/invoice.service.js";
import { sampleBatches, sampleCrops, sampleOperators, samplePaidOrders } from "../dist/data/seed.js";
import type { AuthInstance } from "../dist/auth/auth.js";
import type { Request, Response } from "express";
import type { Db } from "mongodb";

function authForToken(): AuthInstance {
  return {
    api: {
      verifyJWT: async ({ body }: { body: { token: string } }) => ({
        payload: body.token === "valid"
          ? { email: "operator@example.test", sub: "operator-id", aud: "https://api.example.test" }
          : null,
      }),
    },
  } as unknown as AuthInstance;
}

function databaseForUser(role: string, isVerified = false, email = "operator@example.test"): Db {
  const user = { id: "operator-id", email, name: "Test User", role, isVerified };
  return {
    collection: () => ({
      findOne: async (filter: { email: string }) => filter.email === email ? user : null,
    }),
  } as unknown as Db;
}

function requestWithToken(authorization?: string): Request {
  return {
    headers: {},
    get: (name: string) => name.toLowerCase() === "authorization" ? authorization : undefined,
  } as unknown as Request;
}

function mockResponse() {
  let statusCode = 200;
  let responseBody: unknown;
  const response = {
    status(code: number) {
      statusCode = code;
      return response;
    },
    json(body: unknown) {
      responseBody = body;
      return response;
    },
  } as unknown as Response;
  return { response, get statusCode() { return statusCode; }, get responseBody() { return responseBody; } };
}

test("Mongoose models map to their five application collections", () => {
  assert.deepEqual(
    [Crop, Batch, Order, Payment, Review].map((model) => model.collection.collectionName),
    ["crops", "batches", "orders", "payments", "reviews"],
  );
});

test("JWT and role middleware enforce authentication, role, and operator verification", async () => {
  const request = requestWithToken("Bearer valid");
  const pendingAuth = authForToken();
  await verifyToken(pendingAuth)(request, mockResponse().response, () => {});

  let workspaceAllowed = false;
  await verifyOperator(databaseForUser("operator"))(request, mockResponse().response, () => {
    workspaceAllowed = true;
  });

  assert.equal(workspaceAllowed, true);

  const denied = mockResponse();
  let batchManagementAllowed = false;
  await verifyOperator(databaseForUser("operator"), true)(request, denied.response, () => {
    batchManagementAllowed = true;
  });
  assert.equal(batchManagementAllowed, false);
  assert.equal(denied.statusCode, 403);
  assert.deepEqual(denied.responseBody, {
    message: "Your operator account must be verified before managing harvests.",
  });

  let verifiedOperatorAllowed = false;
  const verifiedRequest = requestWithToken("Bearer valid");
  await verifyToken(pendingAuth)(verifiedRequest, mockResponse().response, () => {});
  await verifyOperator(databaseForUser("operator", true), true)(verifiedRequest, mockResponse().response, () => {
    verifiedOperatorAllowed = true;
  });
  assert.equal(verifiedOperatorAllowed, true);

  const wrongRole = mockResponse();
  await verifyUser(databaseForUser("operator"))(request, wrongRole.response, () => {});
  assert.equal(wrongRole.statusCode, 403);
  const adminAllowed = mockResponse();
  let adminPassed = false;
  await verifyAdmin(databaseForUser("admin"))(request, adminAllowed.response, () => {
    adminPassed = true;
  });
  assert.equal(adminPassed, true);
  assert.equal(adminAllowed.statusCode, 200);
});

test("verifyToken rejects missing and invalid bearer tokens with 401", async () => {
  for (const request of [requestWithToken(), requestWithToken("Bearer invalid")]) {
    const response = mockResponse();
    let nextCalled = false;
    await verifyToken(authForToken())(request, response.response, () => { nextCalled = true; });
    assert.equal(response.statusCode, 401);
    assert.equal(nextCalled, false);
  }
});

test("batch validation rejects minimum orders above batch capacity", () => {
  const parsed = batchInput.safeParse({
    cropId: "507f1f77bcf86cd799439011",
    title: "Early local harvest",
    district: "Naogaon",
    harvestDate: "2027-01-15",
    totalKg: 4,
    pricePerKg: 80,
    minOrderKg: 5,
    description: "A local harvest.",
  });
  assert.equal(parsed.success, false);
});

test("batch validation accepts complete valid listings and applies defaults", () => {
  const parsed = batchInput.safeParse({
    cropId: "507f1f77bcf86cd799439011",
    title: "Early local harvest",
    district: "Naogaon",
    harvestDate: "2027-01-15",
    totalKg: 20,
    pricePerKg: 80,
    minOrderKg: 5,
    description: "A local harvest.",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.deliveryCharge, 0);
    assert.equal(parsed.data.image, "");
  }
});

test("batch capacity edits preserve sold quantity and reject reducing capacity below it", () => {
  assert.equal(batchUpdateInput.safeParse({ totalKg: 80 }).success, true);
  assert.equal(getAvailableKgAfterCapacityChange(100, 70, 80), 50);
  assert.throws(() => getAvailableKgAfterCapacityChange(100, 70, 29), {
    message: "Total capacity cannot be lower than the quantity already sold.",
  });
});

test("public batch filters validate URL values and build a safe MongoDB query", () => {
  const defaultPagination = publicBatchQuery.parse({});
  assert.equal(defaultPagination.page, 1);
  assert.equal(defaultPagination.limit, 9);
  assert.equal(publicBatchQuery.parse({ page: "3" }).page, 3);
  assert.equal(publicBatchQuery.parse({ page: "0" }).page, 1);
  assert.equal(publicBatchQuery.parse({ page: "not-a-number" }).page, 1);

  const parsed = publicBatchQuery.safeParse({
    search: "mango.*",
    category: "Fruit",
    district: "Rajshahi",
    sort: "price-asc",
    page: "2",
    limit: "9",
    availableOnly: "true",
    favorites: "507f1f77bcf86cd799439011",
  });
  assert.equal(parsed.success, true);
  if (!parsed.success) return;

  const query = buildAvailableBatchQuery(parsed.data);
  assert.equal(query.status, "open");
  assert.equal(query.harvestDate, undefined);
  assert.deepEqual(query.category, "Fruit");
  assert.deepEqual(query.district, "Rajshahi");
  assert.deepEqual(query.availableKg, { $gt: 0 });
  assert.equal(query.$or?.[0]?.title?.$regex, "mango\\.\\*");
  assert.equal(query.$or?.[1]?.cropName?.$regex, "mango\\.\\*");
  assert.deepEqual(
    getAvailableBatchSort(parsed.data.sort),
    { pricePerKg: 1, _id: 1 },
  );
  assert.equal(publicBatchQuery.safeParse({ sort: "unknown" }).success, false);
  assert.equal(publicBatchQuery.safeParse({ category: "Other" }).success, false);
  assert.equal(publicBatchQuery.safeParse({ favorites: "not-an-object-id" }).success, false);
});

test("batch listing returns page data and total metadata with nine results per default page", async () => {
  const originalCountDocuments = Batch.countDocuments;
  const originalFind = Batch.find;
  const originalReviewAggregate = Review.aggregate;
  const skips: number[] = [];
  const limits: number[] = [];
  Batch.countDocuments = (() => Promise.resolve(20)) as typeof Batch.countDocuments;
  Review.aggregate = (() => Promise.resolve([])) as typeof Review.aggregate;
  Batch.find = (() => {
    let skip = 0;
    let limit = 0;
    const query = {
      select: () => query,
      sort: () => query,
      skip: (value: number) => { skip = value; skips.push(value); return query; },
      limit: (value: number) => { limit = value; limits.push(value); return query; },
      lean: () => Promise.resolve([{ skip, limit }]),
    };
    return query as unknown as ReturnType<typeof Batch.find>;
  }) as typeof Batch.find;

  try {
    const result = await listAvailableBatches({
      search: "",
      sort: "newest",
      page: 2,
      limit: 9,
      availableOnly: false,
    });
    assert.deepEqual(result, {
      batches: [{ skip: 9, limit: 9, farmAverageRating: null, farmReviewCount: 0 }],
      total: 20,
      page: 2,
      totalPages: 3,
    });
    assert.deepEqual(skips, [9]);
    assert.deepEqual(limits, [9]);

    const outOfRange = await listAvailableBatches({
      search: "",
      sort: "newest",
      page: 8,
      limit: 9,
      availableOnly: false,
    });
    assert.deepEqual(outOfRange, {
      batches: [{ skip: 18, limit: 9, farmAverageRating: null, farmReviewCount: 0 }],
      total: 20,
      page: 3,
      totalPages: 3,
    });
    assert.deepEqual(skips, [9, 63, 18]);
    assert.deepEqual(limits, [9, 9, 9]);
  } finally {
    Batch.countDocuments = originalCountDocuments;
    Batch.find = originalFind;
    Review.aggregate = originalReviewAggregate;
  }
});

test("crop validation applies active and optional-field defaults and rejects legacy categories", () => {
  const parsed = cropInput.safeParse({
    name: "Chinigura Aromatic Rice",
    category: "Rice & Grain",
    description: "Aromatic rice from Naogaon.",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.isActive, true);
    assert.equal(parsed.data.image, "");
    assert.equal(parsed.data.season, "");
  }

  assert.equal(cropInput.safeParse({
    name: "Himsagar Mango",
    category: "Mango",
    description: "A sweet mango.",
  }).success, false);
  assert.equal(Crop.schema.path("name").options.unique, true);
  assert.equal(Crop.schema.path("isActive").defaultValue, true);
});

test("order validation requires buyer phone, delivery district, batch, and positive quantity", () => {
  const parsed = orderInput.safeParse({
    buyerPhone: "0123456789",
    deliveryAddress: "House 10, Road 2",
    deliveryDistrict: "Dhaka",
    batchId: "507f1f77bcf86cd799439011",
    quantityKg: 2,
  });
  assert.equal(parsed.success, true);
  assert.equal(orderInput.safeParse({
    deliveryAddress: "House 10, Road 2",
    batchId: "507f1f77bcf86cd799439011",
    quantityKg: 2,
  }).success, false);
  assert.equal(orderInput.safeParse({
    buyerPhone: "0123456789",
    deliveryAddress: "House 10, Road 2",
    deliveryDistrict: "Dhaka",
    batchId: "507f1f77bcf86cd799439011",
    quantityKg: 1.5,
  }).success, false);
});

test("review validation only accepts 1–5 star ratings and short comments", () => {
  assert.equal(reviewInput.safeParse({ rating: 5, comment: "Fresh and delicious." }).success, true);
  assert.equal(reviewInput.safeParse({ rating: 0, comment: "Good." }).success, false);
  assert.equal(reviewInput.safeParse({ rating: 6, comment: "Good." }).success, false);
  assert.equal(reviewInput.safeParse({ rating: 4.5, comment: "Good." }).success, false);
  assert.equal(reviewInput.safeParse({ rating: 4, comment: "OK" }).success, false);
});

test("batch schema stores crop snapshots, listing details, and operator contact fields", () => {
  assert.equal(Batch.schema.path("cropId").isRequired, true);
  assert.equal(Batch.schema.path("cropName").isRequired, true);
  assert.equal(Batch.schema.path("title").isRequired, true);
  assert.equal(Batch.schema.path("operatorName").isRequired, true);
  assert.equal(Batch.schema.path("operatorEmail").isRequired, true);
  assert.equal(Batch.schema.path("operatorId"), undefined);
  assert.equal(Batch.schema.path("farmName").isRequired, true);
  assert.equal(Batch.schema.path("status").defaultValue, "open");
  assert.equal(Batch.schema.path("deliveryCharge").defaultValue, 0);
  assert.equal(Batch.schema.path("crop"), undefined);
});

test("order schemas require their single batch reference and quantity", () => {
  assert.equal(Order.schema.path("batchId").isRequired, true);
  assert.equal(Order.schema.path("batchTitle").isRequired, true);
  assert.equal(Order.schema.path("cropName").isRequired, true);
  assert.equal(Order.schema.path("harvestDate").isRequired, true);
  assert.equal(Order.schema.path("operatorEmail").isRequired, true);
  assert.equal(Order.schema.path("farmName").isRequired, true);
  assert.equal(Order.schema.path("buyerName").isRequired, true);
  assert.equal(Order.schema.path("buyerEmail").isRequired, true);
  assert.equal(Order.schema.path("userId"), undefined);
  assert.equal(Order.schema.path("buyerPhone").isRequired, true);
  assert.equal(Order.schema.path("deliveryAddress").isRequired, true);
  assert.equal(Order.schema.path("deliveryDistrict").isRequired, true);
  assert.equal(Order.schema.path("quantityKg").isRequired, true);
  assert.equal(Order.schema.path("image").defaultValue, "");
  assert.equal(Order.schema.path("pricePerKg").isRequired, true);
  assert.equal(Order.schema.path("deliveryCharge").isRequired, true);
  assert.equal(Order.schema.path("totalAmount").isRequired, true);
  assert.equal(Order.schema.path("status").defaultValue, "pending");
  assert.equal(Order.schema.path("paymentStatus").defaultValue, "unpaid");
  assert.deepEqual(Order.schema.path("status").enumValues, [
    "pending",
    "confirmed",
    "dispatched",
    "delivered",
    "failed",
    "cancelled",
  ]);
  assert.deepEqual(Order.schema.path("paymentStatus").enumValues, ["unpaid", "paid", "refund_pending"]);
  assert.equal(Order.schema.path("tranId").options.unique, true);
  assert.equal(Order.schema.path("tranId").options.sparse, true);
  assert.equal(Order.schema.path("batch"), undefined);
  assert.equal(Order.schema.path("buyer"), undefined);
});

test("payment records represent valid, failed, and cancelled outcomes", () => {
  assert.deepEqual(Payment.schema.path("status").enumValues, [
    "VALID",
    "FAILED",
    "CANCELLED",
  ]);
  assert.equal(Payment.schema.path("orderId").isRequired, true);
  assert.equal(Payment.schema.path("batchId").isRequired, true);
  assert.equal(Payment.schema.path("tranId").options.unique, true);
  assert.equal(Payment.schema.path("tranId").options.sparse, true);
  assert.equal(Boolean(Payment.schema.path("valId").isRequired), false);
  assert.equal(Payment.schema.path("currency").defaultValue, "BDT");
  assert.equal(Payment.schema.path("buyerEmail").isRequired, true);
  assert.equal(Payment.schema.path("operatorEmail").isRequired, true);
  assert.equal(Payment.schema.path("cropName").isRequired, true);
});

test("sample data meets the marketplace demo minimums", () => {
  assert.ok(sampleCrops.length >= 8);
  assert.ok(sampleOperators.length >= 2 && sampleOperators.every(({ isVerified }) => isVerified));
  assert.ok(sampleBatches.length >= 10);
  assert.ok(sampleBatches.some(({ availableKg }) => availableKg === 0));
  assert.ok(sampleBatches.some(({ status }) => status === "dispatched"));
  assert.ok(sampleBatches.some(({ status }) => status === "delivered"));
  assert.ok(samplePaidOrders.length >= 3);
});

test("SSLCommerz validation requires a matching valid BDT transaction and amount", () => {
  const validation = {
    status: "VALID",
    tran_id: "khtransaction123",
    val_id: "validation123",
    amount: "125.50",
    currency: "BDT",
  };
  assert.equal(isSuccessfulValidationResponse(validation, 125.5, "khtransaction123", "validation123"), true);
  assert.equal(isSuccessfulValidationResponse({ ...validation, amount: "125.51" }, 125.5, "khtransaction123", "validation123"), false);
  assert.equal(isSuccessfulValidationResponse({ ...validation, amount: "125.491" }, 125.5, "khtransaction123", "validation123"), false);
  assert.equal(isSuccessfulValidationResponse({ ...validation, tran_id: "other" }, 125.5, "khtransaction123", "validation123"), false);
  assert.equal(isSuccessfulValidationResponse({ ...validation, val_id: "other" }, 125.5, "khtransaction123", "validation123"), false);
  assert.equal(isSuccessfulValidationResponse({ ...validation, currency: "USD" }, 125.5, "khtransaction123", "validation123"), false);
  assert.equal(isSuccessfulValidationResponse({ ...validation, status: "FAILED" }, 125.5, "khtransaction123", "validation123"), false);
});

test("valid payment with unavailable batch stock stays VALID and cancels the order for refund", async () => {
  const originalPaymentFindOne = Payment.findOne;
  const originalPaymentFindOneAndUpdate = Payment.findOneAndUpdate;
  const originalOrderFindById = Order.findById;
  const originalOrderUpdateOne = Order.updateOne;
  const originalBatchFindOneAndUpdate = Batch.findOneAndUpdate;
  const order = {
    _id: "order-id",
    batchId: "batch-id",
    batchTitle: "Last mangoes",
    cropName: "Mango",
    image: "",
    harvestDate: new Date("2027-05-10T00:00:00.000Z"),
    operatorEmail: "farmer@example.test",
    farmName: "Green Fields",
    buyerName: "Buyer",
    buyerEmail: "buyer@example.test",
    buyerPhone: "01700000000",
    deliveryAddress: "1 Farm Road",
    deliveryDistrict: "Rajshahi",
    quantityKg: 1,
    pricePerKg: 100,
    deliveryCharge: 0,
    totalAmount: 100,
    status: "pending",
    paymentStatus: "unpaid",
    tranId: "khvalidtransaction",
  };
  const orderUpdates: Array<{ $set?: Record<string, unknown> }> = [];
  let stockFilter: { status?: string; availableKg?: unknown } | undefined;
  let stockUpdate: { $inc?: { availableKg?: number } } | undefined;
  let paymentFields: Record<string, unknown> | undefined;

  Payment.findOne = (async () => ({
    status: "VALID",
    valId: "validated-id",
    cardType: "VISA",
    orderId: "order-id",
  })) as typeof Payment.findOne;
  Payment.findOneAndUpdate = (async (_filter, update) => {
    paymentFields = update.$set as Record<string, unknown>;
    return { status: "VALID", valId: "validated-id" };
  }) as typeof Payment.findOneAndUpdate;
  Order.findById = (async () => order) as typeof Order.findById;
  Order.updateOne = (async (_filter, update) => {
    orderUpdates.push(update as { $set?: Record<string, unknown> });
    return { modifiedCount: 1 };
  }) as typeof Order.updateOne;
  Batch.findOneAndUpdate = (async (filter, update) => {
    stockFilter = filter as { status?: string; availableKg?: unknown };
    stockUpdate = update as { $inc?: { availableKg?: number } };
    return null;
  }) as typeof Batch.findOneAndUpdate;

  try {
    const result = await validateSuccessfulCallback({
      tran_id: "khvalidtransaction",
      val_id: "validated-id",
    });

    assert.deepEqual(result, { orderId: "order-id", status: "VALID" });
    assert.equal(paymentFields?.status, "VALID");
    assert.equal(stockFilter?.status, "open");
    assert.deepEqual(stockFilter?.availableKg, { $gte: 1 });
    assert.equal(stockUpdate?.$inc?.availableKg, -1);
    assert.equal(orderUpdates[0]?.$set?.status, "cancelled");
    assert.equal(orderUpdates[0]?.$set?.paymentStatus, "refund_pending");
  } finally {
    Payment.findOne = originalPaymentFindOne;
    Payment.findOneAndUpdate = originalPaymentFindOneAndUpdate;
    Order.findById = originalOrderFindById;
    Order.updateOne = originalOrderUpdateOne;
    Batch.findOneAndUpdate = originalBatchFindOneAndUpdate;
  }
});

test("AI harvest context carries current batch facts without private operator details", () => {
  const context = JSON.parse(formatAvailableHarvestContext([{
    title: "Early mango harvest",
    cropName: "Mango",
    category: "Fruit",
    district: "Rajshahi",
    harvestDate: new Date("2027-05-10T00:00:00.000Z"),
    pricePerKg: 120,
    availableKg: 35,
    minOrderKg: 5,
    deliveryCharge: 60,
    farmName: "Green Fields",
  }]));
  assert.deepEqual(context, [{
    title: "Early mango harvest",
    crop: "Mango",
    category: "Fruit",
    district: "Rajshahi",
    harvestDate: "2027-05-10",
    pricePerKg: 120,
    availableKg: 35,
    minOrderKg: 5,
    deliveryCharge: 60,
    farmName: "Green Fields",
  }]);
  assert.match(formatAvailableHarvestContext([]), /No open harvest batches/);
});

test("crop tips context uses database crop details", () => {
  const context = formatCropTipsContext({
    cropName: "Himsagar Mango",
    category: "Fruit",
    district: "Rajshahi",
    harvestDate: new Date("2030-06-01T00:00:00.000Z"),
  });
  assert.deepEqual(JSON.parse(context), {
    crop: "Himsagar Mango",
    category: "Fruit",
    district: "Rajshahi",
    expectedHarvestDate: "2030-06-01",
  });
});

test("PDF invoice is generated only for a matching buyer's paid order", async () => {
  const originalFindOne = Order.findOne;
  const paidOrder = {
    _id: "507f1f77bcf86cd799439011",
    tranId: "KH-INVOICE-TEST",
    createdAt: new Date("2030-06-02T00:00:00.000Z"),
    buyerName: "Test Buyer",
    buyerEmail: "buyer@example.test",
    batchTitle: "June Mango Harvest",
    cropName: "Himsagar Mango",
    farmName: "Rajshahi Growers",
    deliveryDistrict: "Dhaka",
    quantityKg: 4,
    pricePerKg: 120,
    deliveryCharge: 60,
    totalAmount: 540,
  };
  Order.findOne = ((filter: { buyerEmail: string; paymentStatus: string }) => ({
    lean: async () => filter.buyerEmail === "buyer@example.test" && filter.paymentStatus === "paid"
      ? paidOrder
      : null,
  })) as typeof Order.findOne;
  try {
    const pdf = await createPaidOrderInvoice("507f1f77bcf86cd799439011", "buyer@example.test");
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    await assert.rejects(
      createPaidOrderInvoice("507f1f77bcf86cd799439011", "another@example.test"),
      { status: 404 },
    );
  } finally {
    Order.findOne = originalFindOne;
  }
});

test("dashboard analytics pipelines scope operators, buyers, and charts to valid payments", () => {
  const operatorPipeline = buildOperatorSalesPipeline("grower@example.test");
  assert.deepEqual(operatorPipeline[0], { $match: { status: "VALID" } });
  assert.ok(operatorPipeline.some((stage) =>
    JSON.stringify(stage).includes('"batch.operatorEmail":"grower@example.test"'),
  ));
  assert.ok(operatorPipeline.some((stage) => JSON.stringify(stage).includes('"totalRevenue":{"$sum":"$revenue"}')));
  assert.ok(operatorPipeline.some((stage) => JSON.stringify(stage).includes('"totalKgSold":{"$sum":"$kgSold"}')));

  const buyerOrders = buildBuyerOrderStatsPipeline("buyer@example.test");
  assert.deepEqual(buyerOrders[0], { $match: { buyerEmail: "buyer@example.test" } });
  const activeOrdersStage = JSON.stringify(buyerOrders[1]);
  assert.ok(activeOrdersStage.includes('"confirmed","dispatched"'));
  assert.ok(!activeOrdersStage.includes('"pending"'));
  const buyerPurchases = buildBuyerPurchasesPipeline("buyer@example.test");
  assert.deepEqual(buyerPurchases[0], { $match: { buyerEmail: "buyer@example.test", status: "VALID" } });

  const monthlyRevenue = buildMonthlyRevenuePipeline(new Date("2026-01-01T00:00:00Z"));
  assert.deepEqual(monthlyRevenue[0], {
    $match: {
      status: "VALID",
      createdAt: {
        $gte: new Date("2026-01-01T00:00:00Z"),
        $lt: new Date("2027-01-01T00:00:00Z"),
      },
    },
  });
  assert.ok(JSON.stringify(buildAdminUserAnalyticsPipeline()).includes('"totalOperators":{"$sum"'));
});

test("admin list filters only accept supported roles and entity statuses", () => {
  assert.equal(isAdminUserRole("operator"), true);
  assert.equal(isAdminUserRole("unexpected"), false);
  assert.equal(isBatchStatus("open"), true);
  assert.equal(isBatchStatus("unknown"), false);
  assert.equal(isPaymentStatus("VALID"), true);
  assert.equal(isPaymentStatus("pending"), false);
});

test("protected routes reject wrong roles and unverified batch changes", async (t) => {
  const app = express();
  const auth = authForToken();
  app.use("/api/admin", adminRoutes(auth, databaseForUser("user")));
  app.use("/api/operator", operatorDashboardRoutes(auth, databaseForUser("user")));
  app.use("/api/orders", orderRoutes(auth, databaseForUser("operator")));
  app.use("/api/payments", paymentRoutes(auth, databaseForUser("operator")));
  app.use("/api/batches", publicBatchRoutes(auth, databaseForUser("operator")));
  const server = app.listen(0);
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const requests: Array<[string, RequestInit?]> = [
    ["/api/admin/analytics"],
    ["/api/admin/stats"],
    ["/api/admin/users?role=user"],
    ["/api/admin/batches"],
    ["/api/admin/transactions"],
    ["/api/admin/payments"],
    ["/api/admin/users/507f1f77bcf86cd799439011/verification", { method: "PATCH" }],
    ["/api/admin/users/507f1f77bcf86cd799439011/verify", { method: "PATCH" }],
    ["/api/operator/analytics"],
    ["/api/operator/stats"],
    ["/api/operator/batches/507f1f77bcf86cd799439011/orders"],
    ["/api/orders/stats"],
    ["/api/orders/my"],
    ["/api/orders/507f1f77bcf86cd799439011"],
    ["/api/payments"],
    ["/api/payments/my"],
    ["/api/batches", { method: "POST" }],
    ["/api/batches/507f1f77bcf86cd799439011", { method: "PATCH" }],
    ["/api/batches/507f1f77bcf86cd799439011/status", { method: "PATCH" }],
    ["/api/batches/507f1f77bcf86cd799439011", { method: "DELETE" }],
  ];
  for (const [path, init] of requests) {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { Authorization: "Bearer valid", ...init?.headers },
    });
    assert.equal(response.status, 403, `${path} should reject the wrong role`);
  }
});

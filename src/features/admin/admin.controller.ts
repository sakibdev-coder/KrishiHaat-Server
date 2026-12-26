import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import {
  getMarketplaceAnalytics, getPendingOperators, isAdminUserRole, isBatchStatus, isPaymentStatus,
  listAdminBatches, listAdminTransactions, listAdminUsers, updateOperatorVerification, verifyOperator,
} from "./admin.service.ts";
import mongoose from "mongoose";
import { z } from "zod";
import { listCrops } from "../crop/crop.service.ts";

export const getAnalytics = asyncRoute(async (_request, response) => {
  response.json(await getMarketplaceAnalytics());
});

export const getOperators = asyncRoute(async (_request, response) => {
  response.json(await getPendingOperators());
});

export const getCrops = asyncRoute(async (_request, response) => {
  response.json(await listCrops(true));
});

export const getUsers = asyncRoute(async (request, response) => {
  const role = request.query.role;
  if (role !== undefined && (typeof role !== "string" || !isAdminUserRole(role))) {
    throw new HttpError(400, "Invalid role filter.");
  }
  response.json(await listAdminUsers(role as string | undefined));
});

export const getBatches = asyncRoute(async (request, response) => {
  const status = request.query.status;
  if (status !== undefined && (typeof status !== "string" || !isBatchStatus(status))) {
    throw new HttpError(400, "Invalid batch status filter.");
  }
  response.json(await listAdminBatches(status as string | undefined));
});

export const getTransactions = asyncRoute(async (request, response) => {
  const status = request.query.status;
  if (status !== undefined && (typeof status !== "string" || !isPaymentStatus(status))) {
    throw new HttpError(400, "Invalid payment status filter.");
  }
  response.json(await listAdminTransactions(status as string | undefined));
});

export const patchOperatorVerification = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid application id.");
  const application = await verifyOperator(id);
  response.json({ id: application.id, status: application.status });
});

const verificationInput = z.object({ isVerified: z.boolean() });

export const patchUserVerification = asyncRoute(async (request, response) => {
  const id = request.params.id;
  const parsed = verificationInput.safeParse(request.body);
  if (typeof id !== "string" || !mongoose.isValidObjectId(id) || !parsed.success) {
    throw new HttpError(400, "Provide a valid operator id and verification status.");
  }
  response.json(await updateOperatorVerification(id, parsed.data.isVerified));
});

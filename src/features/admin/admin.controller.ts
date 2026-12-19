import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { getMarketplaceAnalytics, getPendingOperators, verifyOperator } from "./admin.service.ts";
import mongoose from "mongoose";

export const getAnalytics = asyncRoute(async (_request, response) => {
  response.json(await getMarketplaceAnalytics());
});

export const getOperators = asyncRoute(async (_request, response) => {
  response.json(await getPendingOperators());
});

export const patchOperatorVerification = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid application id.");
  const application = await verifyOperator(id);
  response.json({ id: application.id, status: application.status });
});

import { z } from "zod";
import { getAuthenticatedUser } from "../../auth/roles.ts";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { createOperatorApplication, getOperatorAnalytics, getOperatorBatchReport } from "./operator.service.ts";
import mongoose from "mongoose";

const applicationInput = z.object({
  farmName: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(5).max(30),
  note: z.string().trim().min(10).max(1000),
});

export const postOperatorApplication = asyncRoute(async (request, response) => {
  const parsed = applicationInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Provide valid cooperative and contact details.");
  const user = getAuthenticatedUser(request);
  const application = await createOperatorApplication({
    ...parsed.data,
    email: user.email,
  });
  response.status(201).json(application);
});

export const getOperatorDashboardAnalytics = asyncRoute(async (request, response) => {
  const user = getAuthenticatedUser(request);
  response.json(await getOperatorAnalytics(user.email));
});

export const getOperatorBatchOrders = asyncRoute(async (request, response) => {
  const id = request.params.id;
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid batch id.");
  const user = getAuthenticatedUser(request);
  response.json(await getOperatorBatchReport(id, user.email, user.role === "admin"));
});

import { z } from "zod";
import { AuthRequest } from "../../auth/roles.ts";
import { asyncRoute } from "../../common/asyncRoute.ts";
import { HttpError } from "../../common/errors.ts";
import { createOperatorApplication } from "./operator.service.ts";

const applicationInput = z.object({
  cooperativeName: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(5).max(30),
  note: z.string().trim().min(10).max(1000),
});

export const postOperatorApplication = asyncRoute(async (request, response) => {
  const parsed = applicationInput.safeParse(request.body);
  if (!parsed.success) throw new HttpError(400, "Provide valid cooperative and contact details.");
  const user = (request as AuthRequest).user!;
  const application = await createOperatorApplication({
    ...parsed.data,
    userId: user.id,
    email: user.email,
  });
  response.status(201).json({ id: application?.id, status: application?.status });
});

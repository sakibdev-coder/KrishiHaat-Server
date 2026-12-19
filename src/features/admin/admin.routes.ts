import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import { requireRoles } from "../../auth/roles.ts";
import { getAnalytics, getOperators, patchOperatorVerification } from "./admin.controller.ts";

export function adminRoutes(auth: AuthInstance) {
  const router = Router();
  const admin = requireRoles(auth, "admin");
  router.get("/analytics", admin, getAnalytics);
  router.get("/operators", admin, getOperators);
  router.patch("/operators/:id/verify", admin, patchOperatorVerification);
  return router;
}

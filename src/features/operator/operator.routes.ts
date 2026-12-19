import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import { requireRoles } from "../../auth/roles.ts";
import { postOperatorApplication } from "./operator.controller.ts";

export function operatorApplicationRoutes(auth: AuthInstance) {
  return Router().post("/apply", requireRoles(auth, "buyer"), postOperatorApplication);
}

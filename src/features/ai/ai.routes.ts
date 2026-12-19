import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import { requireRoles } from "../../auth/roles.ts";
import { postChat } from "./ai.controller.ts";

export function aiRoutes(auth: AuthInstance) {
  return Router().post("/chat", requireRoles(auth, "buyer", "operator", "admin"), postChat);
}

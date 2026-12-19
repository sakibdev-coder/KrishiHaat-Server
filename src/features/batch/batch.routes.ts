import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import { requireRoles } from "../../auth/roles.ts";
import {
  getAvailableBatches, getOperatorBatches, patchBatch, postBatch, removeBatch,
} from "./batch.controller.ts";

export function publicBatchRoutes() {
  const router = Router();
  router.get("/", getAvailableBatches);
  return router;
}

export function operatorBatchRoutes(auth: AuthInstance) {
  const router = Router();
  const operator = requireRoles(auth, "operator", "admin");
  router.get("/", operator, getOperatorBatches);
  router.post("/", operator, postBatch);
  router.patch("/:id", operator, patchBatch);
  router.delete("/:id", operator, removeBatch);
  return router;
}

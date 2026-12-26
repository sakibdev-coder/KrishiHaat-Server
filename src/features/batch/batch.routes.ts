import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import type { Db } from "mongodb";
import { verifyOperator, verifyToken } from "../../auth/roles.ts";
import { getOperatorBatchOrders } from "../operator/operator.controller.ts";
import {
  getAvailableBatches, getOperatorBatches, getPublicBatchById, patchBatch, postBatch, removeBatch,
} from "./batch.controller.ts";

export function publicBatchRoutes(auth: AuthInstance, database: Db) {
  const router = publicBatchReadRoutes();
  const token = verifyToken(auth);
  const operator = verifyOperator(database);
  const verifiedOperator = verifyOperator(database, true);
  router.get("/:id/orders", token, operator, getOperatorBatchOrders);
  router.post("/", token, verifiedOperator, postBatch);
  router.patch("/:id", token, verifiedOperator, patchBatch);
  router.patch("/:id/status", token, verifiedOperator, patchBatch);
  router.delete("/:id", token, verifiedOperator, removeBatch);
  return router;
}

export function publicBatchReadRoutes() {
  return Router()
    .get("/", getAvailableBatches)
    .get("/:id", getPublicBatchById);
}

export function operatorBatchRoutes(auth: AuthInstance, database: Db) {
  const router = Router();
  const token = verifyToken(auth);
  const operator = verifyOperator(database);
  const verifiedOperator = verifyOperator(database, true);
  router.get("/", token, operator, getOperatorBatches);
  router.post("/", token, verifiedOperator, postBatch);
  router.patch("/:id", token, verifiedOperator, patchBatch);
  router.patch("/:id/status", token, verifiedOperator, patchBatch);
  router.delete("/:id", token, verifiedOperator, removeBatch);
  return router;
}

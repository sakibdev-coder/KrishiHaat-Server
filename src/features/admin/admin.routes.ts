import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import type { Db } from "mongodb";
import { verifyAdmin, verifyToken } from "../../auth/roles.ts";
import {
  getAnalytics, getBatches, getCrops, getOperators, getTransactions, getUsers, patchOperatorVerification, patchUserVerification,
} from "./admin.controller.ts";

export function adminRoutes(auth: AuthInstance, database: Db) {
  const router = Router();
  const token = verifyToken(auth);
  const admin = verifyAdmin(database);
  router.use(token, admin);
  router.get("/analytics", getAnalytics);
  router.get("/stats", getAnalytics);
  router.get("/users", getUsers);
  router.get("/crops", getCrops);
  router.get("/batches", getBatches);
  router.get("/transactions", getTransactions);
  router.get("/payments", getTransactions);
  router.get("/operators", getOperators);
  router.patch("/users/:id/verification", patchUserVerification);
  router.patch("/users/:id/verify", patchUserVerification);
  router.patch("/operators/:id/verify", patchOperatorVerification);
  return router;
}

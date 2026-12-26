import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import type { Db } from "mongodb";
import { optionalAuth, verifyAdmin, verifyToken } from "../../auth/roles.ts";
import { getCrops, patchCrop, postCrop, removeCrop } from "./crop.controller.ts";

export function cropRoutes(auth: AuthInstance, database: Db) {
  const router = Router();
  router.get("/", optionalAuth(auth, database), getCrops);
  const token = verifyToken(auth);
  const admin = verifyAdmin(database);
  router.post("/", token, admin, postCrop);
  router.patch("/:id", token, admin, patchCrop);
  router.delete("/:id", token, admin, removeCrop);
  return router;
}

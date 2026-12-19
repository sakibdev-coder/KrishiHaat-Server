import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import { requireRoles } from "../../auth/roles.ts";
import { getCrops, patchCrop, postCrop, removeCrop } from "./crop.controller.ts";

export function cropRoutes(auth: AuthInstance) {
  const router = Router();
  router.get("/", getCrops);
  router.post("/", requireRoles(auth, "admin"), postCrop);
  router.patch("/:id", requireRoles(auth, "admin"), patchCrop);
  router.delete("/:id", requireRoles(auth, "admin"), removeCrop);
  return router;
}

import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import type { Db } from "mongodb";
import { verifyToken, verifyUser } from "../../auth/roles.ts";
import { postChat, postCropTips } from "./ai.controller.ts";

export function aiRoutes(auth: AuthInstance, database: Db) {
  const user = [verifyToken(auth), verifyUser(database)];
  return Router()
    .post("/chat", ...user, postChat)
    .post("/crop-tips/:batchId", ...user, postCropTips);
}

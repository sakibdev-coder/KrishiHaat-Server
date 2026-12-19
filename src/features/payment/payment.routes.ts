import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import { requireRoles } from "../../auth/roles.ts";
import {
  postPaymentInitiation, postPaymentSuccess, postPaymentUnverified,
} from "./payment.controller.ts";

export function paymentRoutes(auth: AuthInstance) {
  const buyer = requireRoles(auth, "buyer");
  return Router()
    .post("/initiate", buyer, postPaymentInitiation)
    .post("/callback/success", postPaymentSuccess)
    .post("/callback/ipn", postPaymentSuccess)
    .post("/callback/fail", postPaymentUnverified)
    .post("/callback/cancel", postPaymentUnverified);
}

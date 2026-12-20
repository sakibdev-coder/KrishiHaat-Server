import { Router } from "express";
import type { AuthInstance } from "../../auth/auth.ts";
import type { Db } from "mongodb";
import { verifyToken, verifyUser } from "../../auth/roles.ts";
import {
  getBuyerPayments, postPaymentInitiation, postPaymentSuccess, postPaymentUnverified,
} from "./payment.controller.ts";

export function paymentRoutes(auth: AuthInstance, database: Db) {
  const user = [verifyToken(auth), verifyUser(database)];
  return Router()
    .get("/", ...user, getBuyerPayments)
    .get("/my", ...user, getBuyerPayments)
    .post("/initiate", ...user, postPaymentInitiation)
    .post("/callback/success", postPaymentSuccess)
    .post("/callback/ipn", postPaymentSuccess)
    .post("/callback/fail", postPaymentUnverified)
    .post("/callback/cancel", postPaymentUnverified);
}

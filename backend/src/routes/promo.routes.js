import express from "express";
import prisma from "../config/prisma.js";
import { assertUnusedRewardCode } from "../services/reward-voucher-ownership.js";

import {
  createPromo,
  updatePromo,
  deletePromo,
  applyPromo,
  getAllPromos,
  getPromoDetail,
  sendPromoToCustomers,
} from "../controllers/promo.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/permission.middleware.js";

const router = express.Router();

async function publicPromotionOnly(req, res, next) {
  if (req.user.role !== "STAFF") return next();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647)
    return res.status(400).json({ success: false, message: "Invalid Promo ID." });
  try {
    const promo = await prisma.promoCode.findUnique({ where: { id }, select: { code: true } });
    if (!promo) return res.status(404).json({ success: false, message: "Promo code not found." });
    await assertUnusedRewardCode(prisma, promo.code, "PERSONAL_VOUCHER");
    next();
  } catch (error) {
    if (error.message === "PERSONAL_VOUCHER")
      return res.status(404).json({ success: false, message: "Promo code not found." });
    next(error);
  }
}

// Customer
router.post("/apply", authenticate, applyPromo);

// Staff/Admin with promotion permission

router.get(
  "/",
  authenticate,
  requirePermission("MANAGE_PROMOTIONS"),
  getAllPromos,
);

router.get(
  "/:id",
  authenticate,
  requirePermission("MANAGE_PROMOTIONS"),
  publicPromotionOnly,
  getPromoDetail,
);

router.post(
  "/",
  authenticate,
  requirePermission("MANAGE_PROMOTIONS"),
  createPromo,
);

router.post(
  "/:id/send",
  authenticate,
  requirePermission("MANAGE_PROMOTIONS"),
  publicPromotionOnly,
  sendPromoToCustomers,
);

router.put(
  "/:id",
  authenticate,
  requirePermission("MANAGE_PROMOTIONS"),
  publicPromotionOnly,
  updatePromo,
);

router.delete(
  "/:id",
  authenticate,
  requirePermission("MANAGE_PROMOTIONS"),
  publicPromotionOnly,
  deletePromo,
);

export default router;

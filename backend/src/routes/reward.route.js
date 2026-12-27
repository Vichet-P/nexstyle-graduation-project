import express from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import {
  createRewardOption,
  deleteRewardOption,
  getAdminRewardOptions,
  getMyPoints,
  updateRewardOption,
} from "../controllers/reward.controller.js";
import {
  redeemReward,
  getRewardOptions,
  getMyRewardVouchers,
} from "../controllers/redeem.controller.js";

const router = express.Router();

router.get("/my-points", authenticate, getMyPoints);
router.get("/my-vouchers", authenticate, getMyRewardVouchers);
router.post("/redeem", authenticate, redeemReward);

router.get(
  "/admin",
  authenticate,
  authorize("ADMIN"),
  getAdminRewardOptions,
);

router.post(
  "/admin",
  authenticate,
  authorize("ADMIN"),
  createRewardOption,
);

router.put(
  "/admin/:id",
  authenticate,
  authorize("ADMIN"),
  updateRewardOption,
);

router.delete(
  "/admin/:id",
  authenticate,
  authorize("ADMIN"),
  deleteRewardOption,
);

router.get("/", getRewardOptions);

export default router;

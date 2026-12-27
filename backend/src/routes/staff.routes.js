import express from "express";
import prisma from "../config/prisma.js";

import {
  getCommerceReview, confirmReturn, classifyLegacy, retryRecordedPayment, cancelCapturedOrder,
  getAllOrders,
  getCompletionSummary,
  getOrderDetail,
  updateOrderStatus,
} from "../controllers/staff.controller.js";
import {
  getAllMessages,
  getSupportTicketDetail,
  replyToSupportMessage,
  updateSupportTicketStatus,
} from "../controllers/support.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/permission.middleware.js";

import { authorize } from "../middlewares/role.middleware.js";

const router = express.Router();

router.use(authenticate);

router.get("/access", authorize("STAFF", "ADMIN"), async (req, res, next) => {
  try {
    const assignments = req.user.role === "STAFF"
      ? await prisma.staffPermission.findMany({
        where: { userId: req.user.id },
        select: { permission: { select: { name: true } } },
      }) : [];
    res.set("Cache-Control", "private, no-store").json({
      permissions: assignments.map(({ permission }) => permission.name),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/commerce-review", authorize("ADMIN"), getCommerceReview);
router.post("/orders/:id/return", requirePermission("MANAGE_ORDERS"), requirePermission("MANAGE_INVENTORY"), confirmReturn);
router.post("/orders/:id/classify", authorize("ADMIN"), classifyLegacy);
router.post("/orders/:id/retry-settlement", authorize("ADMIN"), retryRecordedPayment);
router.post("/orders/:id/cancel-captured", authorize("ADMIN"), cancelCapturedOrder);

router.get("/overview/completion-summary", requirePermission("MANAGE_ORDERS"), getCompletionSummary);
router.get("/orders", requirePermission("MANAGE_ORDERS"), getAllOrders);

router.get("/orders/:id", requirePermission("MANAGE_ORDERS"), getOrderDetail);

router.patch(
  "/orders/:id/status",
  requirePermission("MANAGE_ORDERS"),
  updateOrderStatus,
);

router.get("/support", requirePermission("MANAGE_SUPPORT"), getAllMessages);

router.get(
  "/support/:id",
  requirePermission("MANAGE_SUPPORT"),
  getSupportTicketDetail,
);

router.post(
  "/support/:id/reply",
  requirePermission("MANAGE_SUPPORT"),
  replyToSupportMessage,
);

router.patch(
  "/support/:id/status",
  requirePermission("MANAGE_SUPPORT"),
  updateSupportTicketStatus,
);

export default router;

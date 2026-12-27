import express from "express";

import {
  submitContactForm,
  getMySupportMessages,
  getMySupportTicketDetail,
  getAllMessages,
  replyToMySupportMessage,
  replyToSupportMessage,
} from "../controllers/support.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/permission.middleware.js";

const router = express.Router();

router.post("/", authenticate, submitContactForm);

router.get("/my-tickets", authenticate, getMySupportMessages);

router.get("/my-tickets/:id", authenticate, getMySupportTicketDetail);

router.post("/my-tickets/:id/reply", authenticate, replyToMySupportMessage);

router.get(
  "/",
  authenticate,
  requirePermission("MANAGE_SUPPORT"),
  getAllMessages,
);

router.post(
  "/:id/reply",
  authenticate,
  requirePermission("MANAGE_SUPPORT"),
  replyToSupportMessage,
);

export default router;

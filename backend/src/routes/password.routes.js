import express from "express";

import {
  requestPasswordReset,
  verifyResetCode,
  resetPassword,
  changePassword,
} from "../controllers/password.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

import { resetRequestIp, resetRequestEmail, resetAttemptIp, resetAttemptEmail } from "../middlewares/security-limits.js";
const router = express.Router();

router.post("/request-reset", resetRequestIp, resetRequestEmail, requestPasswordReset);

router.post("/verify-code", resetAttemptIp, resetAttemptEmail, verifyResetCode);

router.put("/reset-password", resetAttemptIp, resetAttemptEmail, resetPassword);

router.patch("/change", authenticate, changePassword);

export default router;

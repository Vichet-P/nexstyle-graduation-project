import express from "express";

import { authenticate } from "../middlewares/auth.middleware.js";

import { createVnpayPayment, handleVnpayIpn,handleVnpayReturn } from "../controllers/payment.controller.js";

const router = express.Router();

router.post("/vnpay/create", authenticate, createVnpayPayment);
router.get("/vnpay/ipn", handleVnpayIpn); // No auth, called by VNPay server
router.get("/vnpay/return", handleVnpayReturn); // Called by browser redirect after payment

export default router;

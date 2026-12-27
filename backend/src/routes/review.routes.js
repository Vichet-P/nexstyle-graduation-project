import express from "express";

import {
  createReview,
  getProductReviews,
  updateReview,
  deleteReview,
} from "../controllers/review.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";

const router = express.Router();

// Public
router.get("/product/:productId", getProductReviews);

// Customer
router.post("/", authenticate, createReview);
router.patch("/:id", authenticate, updateReview);
router.delete("/:id", authenticate, deleteReview);

export default router;
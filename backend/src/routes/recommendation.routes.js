import express from "express";

import {
  getRecommendations,
  getRelatedProducts,
  getRecommendationStats,
} from "../controllers/recommendation.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = express.Router();

router.get("/", authenticate, getRecommendations);

router.get("/related/:productId", getRelatedProducts);

router.get(
  "/stats",
  authenticate,
  authorize("ADMIN", "STAFF"),
  getRecommendationStats,
);

export default router;
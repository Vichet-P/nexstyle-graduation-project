import express from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/permission.middleware.js";

import {
  getDashboardOverview,
  getRevenueTrends,
  getInventoryAnalytics,
  getSalesByCategory,
  getStaffDashboard,
  getCustomerAnalytics,
} from "../controllers/dashboard.controller.js";

import { exportReport } from "../controllers/report.controller.js";

import { dailyReport } from "../controllers/daily-report.controller.js";

const router = express.Router();

router.get("/daily", authenticate, requirePermission("VIEW_REPORTS"), dailyReport);

router.get(
  "/overview",
  authenticate,
  requirePermission("VIEW_REPORTS"),
  getDashboardOverview,
);

router.get(
  "/revenue",
  authenticate,
  requirePermission("VIEW_REPORTS"),
  getRevenueTrends,
);

router.get(
  "/inventory",
  authenticate,
  requirePermission("VIEW_REPORTS"),
  getInventoryAnalytics,
);

router.get(
  "/sales-by-category",
  authenticate,
  requirePermission("VIEW_REPORTS"),
  getSalesByCategory,
);

router.get(
  "/staff",
  authenticate,
  requirePermission("VIEW_REPORTS"),
  getStaffDashboard,
);

router.get(
  "/customers",
  authenticate,
  requirePermission("VIEW_REPORTS"),
  getCustomerAnalytics,
);

router.get(
  "/export",
  authenticate,
  requirePermission("VIEW_REPORTS"),
  exportReport,
);

export default router;

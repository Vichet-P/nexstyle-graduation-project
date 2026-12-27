import express from "express";

import {
  createStaff,
  getAllStaff,
  updateStaff,
  toggleStaffStatus,
  resetStaffPassword,
  getAllPermissions,
  assignPermission,
  removePermission,
  getStaffPermissions,
} from "../controllers/employee.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = express.Router();

router.use(authenticate, authorize("ADMIN"));
router.post("/", createStaff);
router.get("/", getAllStaff);
router.patch("/:id", updateStaff);
router.patch("/:id/status", toggleStaffStatus);
router.patch("/:id/reset-password", resetStaffPassword);
// Permissions

router.get("/permissions", getAllPermissions);
router.post("/permissions/assign", assignPermission);
router.get("/:id/permissions", getStaffPermissions);
router.delete("/permissions/remove", removePermission);

export default router;

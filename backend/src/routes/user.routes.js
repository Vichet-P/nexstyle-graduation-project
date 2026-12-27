import express from "express";

import {
  getAdminCustomers,
  getProfile,
  updateCustomerStatus,
  updateProfile,
} from "../controllers/user.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = express.Router();

router.get("/customers", authenticate, authorize("ADMIN"), getAdminCustomers);
router.patch(
  "/customers/:id/status",
  authenticate,
  authorize("ADMIN"),
  updateCustomerStatus,
);

router.get("/profile", authenticate, getProfile);
router.put("/profile", authenticate, updateProfile);

export default router;

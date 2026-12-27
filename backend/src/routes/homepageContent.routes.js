import express from "express";

import {
  createHomepageContent,
  deleteHomepageContent,
  getAdminHomepageContent,
  getPublicHomepageContent,
  updateHomepageContent,
} from "../controllers/homepageContent.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = express.Router();

router.get("/", getPublicHomepageContent);

router.get("/admin", authenticate, authorize("ADMIN"), getAdminHomepageContent);
router.post("/admin", authenticate, authorize("ADMIN"), createHomepageContent);
router.put(
  "/admin/:id",
  authenticate,
  authorize("ADMIN"),
  updateHomepageContent,
);
router.delete(
  "/admin/:id",
  authenticate,
  authorize("ADMIN"),
  deleteHomepageContent,
);

export default router;

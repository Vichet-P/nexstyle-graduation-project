import express from "express";

import {
  createCategory,
  getCategories,
  updateCategory,
  deleteCategory,
} from "../controllers/category.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js"
import { authorize } from "../middlewares/role.middleware.js";;

const router = express.Router();

// Public routes
router.get("/", getCategories);

router.post("/", authenticate, authorize("ADMIN"), createCategory);
router.put("/:id", authenticate, authorize("ADMIN"), updateCategory);
router.delete("/:id", authenticate, authorize("ADMIN"), deleteCategory);

export default router;
import express from "express";

import {
  createProduct,
  addColor,
  updateSizeGuide,
  editColor,
  assignImageColor,
  getProducts,
  getManagedProducts,
  getProductById,
  updateProduct,
  deleteProduct,
} from "../controllers/product.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { requirePermission, requireAnyPermission } from "../middlewares/permission.middleware.js";

const router = express.Router();

// Public
router.get("/", getProducts);
router.get("/manage", authenticate, requirePermission("MANAGE_PRODUCTS"), getManagedProducts);
router.get("/manage/:id", authenticate, requirePermission("MANAGE_PRODUCTS"), getProductById);
router.get("/inventory", authenticate, requireAnyPermission(["VIEW_INVENTORY", "MANAGE_INVENTORY"]), getManagedProducts);
router.get("/:id", getProductById);

// Creating an empty catalog entry does not allocate stock.
function requireStockPermission(req, res, next) {
  const stock = req.body?.stock;
  if (stock === undefined || (req.method === "POST" && (stock === 0 || stock === "0"))) return next();
  return requirePermission("MANAGE_INVENTORY")(req, res, next);
}

// Protected
router.patch("/:productId/size-guide", authenticate, requirePermission("MANAGE_PRODUCTS"), updateSizeGuide);
router.post("/:productId/colors", authenticate, requirePermission("MANAGE_PRODUCTS"), addColor);
router.patch("/:productId/colors/:colorId", authenticate, requirePermission("MANAGE_PRODUCTS"), editColor);
router.patch("/:productId/images/:imageId/color", authenticate, requirePermission("MANAGE_PRODUCTS"), assignImageColor);

router.post(
  "/",
  authenticate,
  requirePermission("MANAGE_PRODUCTS"),
  requireStockPermission,
  createProduct,
);

router.put(
  "/:id",
  authenticate,
  requirePermission("MANAGE_PRODUCTS"),
  requireStockPermission,
  updateProduct,
);

router.delete(
  "/:id",
  authenticate,
  requirePermission("MANAGE_PRODUCTS"),
  deleteProduct,
);

export default router;

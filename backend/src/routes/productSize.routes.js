import express from "express";

import {
  addProductSize,
  getInventory,
  getProductSizes,
  updateProductSize,
  transferStock,
  saveMatrix,
  removeColor,
  deleteProductSize,
} from "../controllers/productSize.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import {
  requireAnyPermission,
  requirePermission,
} from "../middlewares/permission.middleware.js";

const router = express.Router();
const manageInventory = "MANAGE_INVENTORY";

router.get(
  "/",
  authenticate,
  requireAnyPermission(["VIEW_INVENTORY", manageInventory], {
    canManageInventory: manageInventory,
  }),
  getInventory,
);

router.post("/:productId", authenticate, authorize("ADMIN"), addProductSize);

router.post("/:productId/transfer", authenticate, requirePermission(manageInventory), transferStock);

router.put("/:productId/matrix", authenticate, authorize("ADMIN"), saveMatrix);
router.delete("/:productId/colors/:colorId", authenticate, authorize("ADMIN"), removeColor);

router.get("/:productId", getProductSizes);

router.put(
  "/:id",
  authenticate,
  requirePermission(manageInventory),
  updateProductSize,
);

router.delete("/:id", authenticate, authorize("ADMIN"), deleteProductSize);

export default router;

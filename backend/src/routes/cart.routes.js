import express from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import {
  addToCart,
  getCart,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "../controllers/cart.controller.js";

const router = express.Router();

router.post("/", authenticate, addToCart);
router.get("/", authenticate, getCart);

router.put("/item/:id", authenticate, updateCartItem);

router.delete("/item/:id", authenticate, removeCartItem);

router.delete("/clear", authenticate, clearCart);

export default router;

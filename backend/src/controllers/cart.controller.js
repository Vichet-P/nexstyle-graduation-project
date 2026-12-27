import {
  addToCartService,
  getCartService,
  updateCartItemService,
  removeCartItemService,
  clearCartService,
} from "../services/cart.service.js";

import { validateCartInput } from "../utils/cart.validation.js";

const ERROR_MESSAGES = {
  PRODUCT_NOT_FOUND: "Product not found.",
  SIZE_NOT_FOUND: "Selected size not available.",
  VARIANT_RESELECTION_REQUIRED: "Select an available color and size again.",
  INSUFFICIENT_STOCK: "Insufficient stock available.",
  ITEM_NOT_FOUND: "Cart item not found.",
};

// Add To Cart
export const addToCart = async (req, res) => {
  try {
    const { productId, size, productSizeId, quantity } = req.body;

    const { valid, errors } = validateCartInput({
      productId,
      size,
      productSizeId,
      quantity,
    });

    if (!valid) {
      return res.status(422).json({
        success: false,
        errors,
      });
    }

    const item = await addToCartService(req.user.id, productId, size, quantity, productSizeId);

    return res.status(201).json({
      success: true,
      item,
    });
  } catch (error) {
    console.error(error);

    if (ERROR_MESSAGES[error.message]) {
      return res.status(400).json({
        success: false,
        message: ERROR_MESSAGES[error.message],
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// Get Cart
export const getCart = async (req, res) => {
  try {
    const cart = await getCartService(req.user.id);

    return res.status(200).json({
      success: true,
      cart,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// Update Cart Item Quantity
export const updateCartItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { quantity } = req.body;

    const item = await updateCartItemService(id, quantity, req.user.id);

    return res.status(200).json({
      success: true,
      item,
    });
  } catch (error) {
    console.error(error);
    if (error.message === "INVALID_QUANTITY") {
      return res.status(422).json({
        success: false,
        errors: {
          quantity: "Quantity must be a positive integer",
        },
      });
    }

    if (ERROR_MESSAGES[error.message]) {
      return res.status(400).json({
        success: false,
        message: ERROR_MESSAGES[error.message],
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// Remove Item
export const removeCartItem = async (req, res) => {
  try {
    const { id } = req.params;

    await removeCartItemService(id, req.user.id);

    return res.status(200).json({
      success: true,
      message: "Item removed from cart",
    });
  } catch (error) {
    console.error(error);

    if (ERROR_MESSAGES[error.message]) {
      return res.status(404).json({
        success: false,
        message: ERROR_MESSAGES[error.message],
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// Clear Cart
export const clearCart = async (req, res) => {
  try {
    await clearCartService(req.user.id);

    return res.status(200).json({
      success: true,
      message: "Cart cleared successfully",
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

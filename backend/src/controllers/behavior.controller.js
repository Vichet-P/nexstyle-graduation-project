import { trackBehaviorService } from "../services/behavior.service.js";

const VALID_ACTION_TYPES = new Set([
  "VIEW",
  "CLICK",
  "CART",
  "WISHLIST",
  // PURCHASE is emitted only by the server-side checkout/payment transactions.
]);

export const trackBehavior = async (req, res) => {
  try {
    const { productId, actionType } = req.body;

    if (!productId || !actionType) {
      return res.status(400).json({
        success: false,
        message: "productId and actionType are required.",
      });
    }

    if (!VALID_ACTION_TYPES.has(actionType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid action type.",
      });
    }

    await trackBehaviorService(req.user.id, productId, actionType);

    return res.status(201).json({
      success: true,
      message: "Behavior tracked.",
    });
  } catch (error) {
    console.error("[Behavior Controller]", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

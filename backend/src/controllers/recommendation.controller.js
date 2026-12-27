import {
  getRecommendationsService,
  getRelatedProductsService,
  getRecommendationStatsService,
} from "../services/recommendation.service.js";

const normalizeLimit = (value, fallback = 8) => {
  const number = Number(value);
  const parsed = Number.isFinite(number) && number !== 0 ? Math.floor(number) : fallback;
  return Math.min(Math.max(parsed, 1), 24);
};

export const getRecommendations = async (req, res) => {
  try {
    const limit = normalizeLimit(req.query.limit);

    const products = await getRecommendationsService(req.user.id, limit);

    return res.status(200).json({
      success: true,
      algorithm: "HYBRID_WEIGHTED_RECOMMENDATION",
      count: products.length,
      products,
    });
  } catch (error) {
    console.error("[Recommendation Controller]", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

export const getRelatedProducts = async (req, res) => {
  try {
    const limit = normalizeLimit(req.query.limit, 4);

    const products = await getRelatedProductsService(
      req.params.productId,
      limit,
    );

    return res.status(200).json({
      success: true,
      algorithm: "CONTENT_BASED_RELATED_PRODUCTS",
      count: products.length,
      products,
    });
  } catch (error) {
    if (error.message === "INVALID_PRODUCT_ID") {
      return res.status(400).json({ success: false, message: "A valid product ID is required." });
    }
    console.error("[Related Products Controller]", error);

    if (error.message === "PRODUCT_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};

export const getRecommendationStats = async (req, res) => {
  try {
    const stats = await getRecommendationStatsService();

    return res.status(200).json({
      success: true,
      stats,
    });
  } catch (error) {
    console.error("[Recommendation Stats Controller]", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error.",
    });
  }
};
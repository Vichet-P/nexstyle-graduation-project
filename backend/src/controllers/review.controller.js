import {
  createReviewService,
  getProductReviewsService,
  updateReviewService,
  deleteReviewService,
} from "../services/review.service.js";
import { validateReviewInput } from "../utils/review.validation.js";

// Helper function to keep controllers DRY
const handleControllerError = (res, error) => {
  console.error("[Review Controller Error]:", error);

  if (error.message === "PRODUCT_NOT_FOUND") {
    return res
      .status(404)
      .json({
        success: false,
        message: "The requested product does not exist.",
      });
  }
  if (error.message === "REVIEW_ALREADY_EXISTS") {
    return res
      .status(400)
      .json({
        success: false,
        message: "You have already reviewed this product.",
      });
  }
  if (error.message === "REVIEW_NOT_FOUND") {
    return res
      .status(404)
      .json({
        success: false,
        message: "Review not found or you do not have permission to modify it.",
      });
  }

  return res
    .status(500)
    .json({ success: false, message: "An internal server error occurred." });
};

// =================================================
// CREATE REVIEW
// =================================================
export const createReview = async (req, res) => {
  try {
    const { productId, rating, comment } = req.body;

    const { valid, errors } = validateReviewInput({
      productId,
      rating,
      comment,
    });
    if (!valid) {
      return res.status(422).json({ success: false, errors });
    }

    const review = await createReviewService(
      req.user.id,
      productId,
      rating,
      comment,
    );

    return res.status(201).json({ success: true, review });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// =================================================
// GET PRODUCT REVIEWS
// =================================================
export const getProductReviews = async (req, res) => {
  try {
    const productId = req.params.productId;

    if (isNaN(Number(productId))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Product ID.",
      });
    }

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;

    const result = await getProductReviewsService(productId, page, limit);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// =================================================
// UPDATE REVIEW
// =================================================
export const updateReview = async (req, res) => {
  try {
    const reviewId = req.params.id;
    const { rating, comment } = req.body;

    if (isNaN(Number(reviewId))) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid Review ID." });
    }

    // Pass 'true' as the second argument to skip the Product ID check
    const { valid, errors } = validateReviewInput({ rating, comment }, true);
    if (!valid) {
      return res.status(422).json({ success: false, errors });
    }

    await updateReviewService(reviewId, req.user.id, rating, comment);

    return res
      .status(200)
      .json({ success: true, message: "Review successfully updated." });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// =================================================
// DELETE REVIEW
// =================================================
export const deleteReview = async (req, res) => {
  try {
    const reviewId = req.params.id;

    if (isNaN(Number(reviewId))) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid Review ID." });
    }

    await deleteReviewService(reviewId, req.user.id);

    return res
      .status(200)
      .json({ success: true, message: "Review successfully deleted." });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

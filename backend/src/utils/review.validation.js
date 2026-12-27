export const validateReviewInput = (data, isUpdate = false) => {
  const errors = {};
  const rating = Number(data.rating);

  // Only require productId if we are creating a new review
  if (!isUpdate && (!data.productId || isNaN(Number(data.productId)))) {
    errors.productId = "A valid Product ID is required.";
  }

  if (isNaN(rating) || rating < 1 || rating > 5) {
    errors.rating = "Rating must be a number between 1 and 5.";
  }

  if (
    data.comment &&
    typeof data.comment === "string" &&
    data.comment.length > 500
  ) {
    errors.comment = "Comment cannot exceed 500 characters.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

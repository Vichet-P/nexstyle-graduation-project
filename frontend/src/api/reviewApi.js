import axiosClient from "./axiosClient";

export const reviewApi = {
  getProductReviews: async (productId, params = {}) => {
    const response = await axiosClient.get(`/reviews/product/${productId}`, {
      params,
    });

    return response.data;
  },

  createReview: async ({ productId, rating, comment }) => {
    const response = await axiosClient.post("/reviews", {
      productId,
      rating,
      comment,
    });

    return response.data;
  },
};

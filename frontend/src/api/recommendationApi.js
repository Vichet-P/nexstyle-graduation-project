import axiosClient from "./axiosClient";

export const recommendationApi = {
  getRecommendations: async (params = {}) => {
    const response = await axiosClient.get("/recommendations", {
      params,
    });

    return response.data;
  },

  getRelatedProducts: async (productId, params = {}) => {
    const response = await axiosClient.get(
      `/recommendations/related/${productId}`,
      {
        params,
      },
    );

    return response.data;
  },

  getRecommendationStats: async () => {
    const response = await axiosClient.get("/recommendations/stats");

    return response.data;
  },
};
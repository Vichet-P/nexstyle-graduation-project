import axiosClient from "./axiosClient";

export const wishlistApi = {
  getWishlist: async () => {
    const response = await axiosClient.get("/wishlist");
    return response.data;
  },

  addToWishlist: async (productId) => {
    const response = await axiosClient.post(`/wishlist/${productId}`);
    return response.data;
  },

  removeFromWishlist: async (productId) => {
    const response = await axiosClient.delete(`/wishlist/${productId}`);
    return response.data;
  },

  checkWishlist: async (productId) => {
    const response = await axiosClient.get(`/wishlist/check/${productId}`);
    return response.data;
  },
};

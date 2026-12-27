import axiosClient from "./axiosClient";

export const cartApi = {
  getCart: async () => {
    const response = await axiosClient.get("/cart");
    return response.data;
  },

  addToCart: async (data) => {
    const response = await axiosClient.post("/cart", data);
    return response.data;
  },

  updateCartItem: async (itemId, quantity) => {
    const response = await axiosClient.put(`/cart/item/${itemId}`, {
      quantity,
    });

    return response.data;
  },

  removeCartItem: async (itemId) => {
    const response = await axiosClient.delete(`/cart/item/${itemId}`);
    return response.data;
  },

  clearCart: async () => {
    const response = await axiosClient.delete("/cart/clear");
    return response.data;
  },
};

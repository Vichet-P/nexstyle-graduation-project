import axiosClient from "./axiosClient";

export const orderApi = {
  checkoutPreview: async () => {
    const response = await axiosClient.get("/orders/checkout");
    return response.data;
  },

  createOrder: async (payload) => {
    const body =
      typeof payload === "string"
        ? {
            paymentMethod: payload,
          }
        : payload;

    const response = await axiosClient.post("/orders", body);
    return response.data;
  },

  getMyOrders: async () => {
    const response = await axiosClient.get("/orders/my-orders");
    return response.data;
  },

  getOrderById: async (id) => {
    const response = await axiosClient.get(`/orders/${id}`);
    return response.data;
  },

  cancelOrder: async (id) => {
    const response = await axiosClient.patch(`/orders/${id}/cancel`);
    return response.data;
  },
};
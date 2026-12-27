import axiosClient from "./axiosClient";

export const promoApi = {
  getPromos: async () => {
    const response = await axiosClient.get("/promos");
    return response.data;
  },

  getPromoDetail: async (id) => {
    const response = await axiosClient.get(`/promos/${id}`);
    return response.data;
  },

  createPromo: async (payload) => {
    const response = await axiosClient.post("/promos", payload);
    return response.data;
  },

  updatePromo: async (id, payload) => {
    const response = await axiosClient.put(`/promos/${id}`, payload);
    return response.data;
  },

  deletePromo: async (id) => {
    const response = await axiosClient.delete(`/promos/${id}`);
    return response.data;
  },

  sendPromo: async (id) => {
    const response = await axiosClient.post(`/promos/${id}/send`);
    return response.data;
  },

  applyPromo: async ({ code, cartTotal }) => {
    const response = await axiosClient.post("/promos/apply", {
      code,
      cartTotal,
    });

    return response.data;
  },
};

import axiosClient from "./axiosClient";

export const rewardApi = {
  getMyPoints: async () => {
    const response = await axiosClient.get("/rewards/my-points");
    return response.data;
  },

  getRewardOptions: async () => {
    const response = await axiosClient.get("/rewards");
    return response.data;
  },

  getMyVouchers: async () => {
    const response = await axiosClient.get("/rewards/my-vouchers");
    return response.data;
  },

  redeemReward: async (rewardCode) => {
    const response = await axiosClient.post("/rewards/redeem", {
      rewardCode,
    });

    return response.data;
  },

  getAdminRewards: async () => {
    const response = await axiosClient.get("/rewards/admin");
    return response.data;
  },

  createReward: async (payload) => {
    const response = await axiosClient.post("/rewards/admin", payload);
    return response.data;
  },

  updateReward: async (id, payload) => {
    const response = await axiosClient.put(`/rewards/admin/${id}`, payload);
    return response.data;
  },

  deleteReward: async (id) => {
    const response = await axiosClient.delete(`/rewards/admin/${id}`);
    return response.data;
  },
};

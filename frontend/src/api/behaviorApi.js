import axiosClient from "./axiosClient";

export const behaviorApi = {
  trackBehavior: async ({ productId, actionType }) => {
    const response = await axiosClient.post("/behaviors", {
      productId,
      actionType,
    });

    return response.data;
  },
};
import axiosClient, { getSessionGeneration } from "./axiosClient";

const sessionOptions = () => ({
  refreshBeforeRequest: true,
  _sessionGeneration: getSessionGeneration(),
});

export const notificationApi = {
  getMyNotifications: async () => {
    const response = await axiosClient.get("/notifications", sessionOptions());
    return response.data;
  },

  markRead: async (id) => {
    const response = await axiosClient.patch(`/notifications/${id}/read`, {}, sessionOptions());
    return response.data;
  },

  markAllRead: async () => {
    const response = await axiosClient.patch("/notifications/read-all", {}, sessionOptions());
    return response.data;
  },
};

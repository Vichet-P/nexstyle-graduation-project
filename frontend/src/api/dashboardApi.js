import axiosClient from "./axiosClient";

export const dashboardApi = {
  getDailyReport: async (params, signal) => (await axiosClient.get("/dashboard/daily", { params, signal })).data,
  downloadDailyReport: async (params, signal) =>
    (await axiosClient.get("/dashboard/daily", { params, signal, responseType: "blob" })).data,
  getOverview: async () => {
    const response = await axiosClient.get("/dashboard/overview");
    return response.data;
  },

  getRevenueTrends: async () => {
    const response = await axiosClient.get("/dashboard/revenue");
    return response.data;
  },

  getInventoryAnalytics: async () => {
    const response = await axiosClient.get("/dashboard/inventory");
    return response.data;
  },

  getSalesByCategory: async () => {
    const response = await axiosClient.get("/dashboard/sales-by-category");
    return response.data;
  },

  getStaffDashboard: async () => {
    const response = await axiosClient.get("/dashboard/staff");
    return response.data;
  },

  getCustomerAnalytics: async () => {
    const response = await axiosClient.get("/dashboard/customers");
    return response.data;
  },

  exportReport: async ({ type, format, period }) => {
    const response = await axiosClient.get("/dashboard/export", {
      params: { type, format, period },
      responseType: "blob",
    });

    return response.data;
  },
};

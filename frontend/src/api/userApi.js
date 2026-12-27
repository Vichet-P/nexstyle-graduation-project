import axiosClient from "./axiosClient";

export const userApi = {
  getCustomers: async () => {
    const response = await axiosClient.get("/users/customers");
    return response.data;
  },

  updateCustomerStatus: async (id, isActive) => {
    const response = await axiosClient.patch(`/users/customers/${id}/status`, {
      isActive,
    });
    return response.data;
  },

  getProfile: async ({ signal } = {}) => {
    const response = await axiosClient.get("/users/profile", { signal });
    return response.data;
  },

  updateProfile: async (data, { signal } = {}) => {
    const response = await axiosClient.put("/users/profile", data, { signal });
    return response.data;
  },
};

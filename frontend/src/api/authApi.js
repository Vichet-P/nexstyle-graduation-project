import axiosClient, { refreshSession, clearSession } from "./axiosClient";

export const authApi = {
  register: async (data) => {
    const response = await axiosClient.post("/auth/register", data);
    return response.data;
  },

  login: async (data) => {
    const response = await axiosClient.post("/auth/login", data);
    return response.data;
  },

  refresh: async () => {
    const response = await refreshSession();
    return response.data;
  },

  logout: async () => {
    clearSession();
    const response = await axiosClient.post("/auth/logout");
    return response.data;
  },

  me: async () => {
    const response = await axiosClient.get("/auth/me");
    return response.data;
  },
};
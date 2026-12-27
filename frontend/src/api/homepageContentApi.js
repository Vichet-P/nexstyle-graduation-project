import axiosClient from "./axiosClient";

export const homepageContentApi = {
  getPublicContent: async () => {
    const response = await axiosClient.get("/homepage-content");
    return response.data;
  },

  getAdminContent: async () => {
    const response = await axiosClient.get("/homepage-content/admin");
    return response.data;
  },

  createContent: async (payload) => {
    const response = await axiosClient.post("/homepage-content/admin", payload);
    return response.data;
  },

  updateContent: async (id, payload) => {
    const response = await axiosClient.put(
      `/homepage-content/admin/${id}`,
      payload,
    );
    return response.data;
  },

  deleteContent: async (id) => {
    const response = await axiosClient.delete(`/homepage-content/admin/${id}`);
    return response.data;
  },
};

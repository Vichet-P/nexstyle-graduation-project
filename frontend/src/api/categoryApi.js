import axiosClient from "./axiosClient";

export const categoryApi = {
  getCategories: async () => {
    const response = await axiosClient.get("/categories");
    return response.data;
  },

  createCategory: async (payload) => {
    const response = await axiosClient.post("/categories", payload);
    return response.data;
  },

  updateCategory: async (id, payload) => {
    const response = await axiosClient.put(`/categories/${id}`, payload);
    return response.data;
  },

  deleteCategory: async (id) => {
    const response = await axiosClient.delete(`/categories/${id}`);
    return response.data;
  },
};

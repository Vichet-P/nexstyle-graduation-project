import axiosClient from "./axiosClient";

export const productApi = {
  getManagedProducts: async (params) => (await axiosClient.get("/products/manage", { params })).data,
  getManagedProduct: async (id) => (await axiosClient.get(`/products/manage/${id}`)).data,
  getInventoryCatalog: async (params) => (await axiosClient.get("/products/inventory", { params })).data,
  getProducts: async (params = {}) => {
    const response = await axiosClient.get("/products", { params });
    return response.data;
  },

  getProductById: async (id) => {
    const response = await axiosClient.get(`/products/${id}`);
    return response.data;
  },

  createProduct: async (payload) => {
    const response = await axiosClient.post("/products", payload);
    return response.data;
  },

  updateProduct: async (id, payload) => {
    const response = await axiosClient.put(`/products/${id}`, payload);
    return response.data;
  },

  updateSizeGuide: async (productId, sizeGuide) => {
    const response = await axiosClient.patch(`/products/${productId}/size-guide`, { sizeGuide });
    return response.data;
  },

  createColor: async (productId, color) => {
    const response = await axiosClient.post(`/products/${productId}/colors`, color);
    return response.data;
  },

  updateColor: async (productId, colorId, color) => {
    const response = await axiosClient.patch(`/products/${productId}/colors/${colorId}`, color);
    return response.data;
  },

  assignImageColor: async (productId, imageId, colorId) => {
    const response = await axiosClient.patch(`/products/${productId}/images/${imageId}/color`, { colorId });
    return response.data;
  },

  deleteProduct: async (id) => {
    const response = await axiosClient.delete(`/products/${id}`);
    return response.data;
  },
};

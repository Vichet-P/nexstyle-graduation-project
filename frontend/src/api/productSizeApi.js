import axiosClient from "./axiosClient";

export const productSizeApi = {
  getInventory: async () => {
    const response = await axiosClient.get("/product-sizes");
    return response.data;
  },

  getProductSizes: async (productId) => {
    const response = await axiosClient.get(`/product-sizes/${productId}`);
    return response.data;
  },

  addProductSizes: async (productId, sizes) => {
    const response = await axiosClient.post(`/product-sizes/${productId}`, {
      sizes,
    });
    return response.data;
  },

  updateProductSize: async (sizeId, stock) => {
    const response = await axiosClient.put(`/product-sizes/${sizeId}`, {
      stock,
    });
    return response.data;
  },

  saveMatrix: async (productId, inventory) => {
    const response = await axiosClient.put(`/product-sizes/${productId}/matrix`, inventory);
    return response.data;
  },

  removeColor: async (productId, colorId) => {
    const response = await axiosClient.delete(`/product-sizes/${productId}/colors/${colorId}`);
    return response.data;
  },

  transferStock: async (productId, transfer) => {
    const response = await axiosClient.post(`/product-sizes/${productId}/transfer`, transfer);
    return response.data;
  },

  deleteProductSize: async (sizeId) => {
    const response = await axiosClient.delete(`/product-sizes/${sizeId}`);
    return response.data;
  },
};

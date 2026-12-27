import axiosClient from "./axiosClient";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

const getAccessToken = () => {
  return localStorage.getItem("accessToken");
};


const handleUploadResponse = async (response) => {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw {
      response: {
        status: response.status,
        data,
      },
      message: data?.message || "Upload failed.",
    };
  }

  return data;
};

export const uploadApi = {
  uploadSingleImage: async ({ folder, file, signal }) => {
    if (!file) {
      throw new Error("Image file is required.");
    }

    const formData = new FormData();
    formData.append("image", file);

    const token = getAccessToken();

    const response = await fetch(`${API_BASE_URL}/uploads/single/${folder}`, {
      method: "POST",
      credentials: "include",
      headers: token
        ? {
            Authorization: `Bearer ${token}`,
          }
        : {},
      body: formData,
      signal,
    });

    return handleUploadResponse(response);
  },

  uploadMultipleImages: async ({ folder, files }) => {
    if (!files || files.length === 0) {
      throw new Error("Image files are required.");
    }

    const formData = new FormData();

    files.forEach((file) => {
      formData.append("images", file);
    });

    const response = await axiosClient.post(`/uploads/multiple/${folder}`, formData);
    return response.data;
  },
};

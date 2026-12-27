import axiosClient from "./axiosClient";

export const passwordApi = {
  changePassword: async (passwords, { signal } = {}) => {
    const response = await axiosClient.patch("/password/change", passwords, { signal });
    return response.data;
  },

  requestReset: async (email) => {
    const response = await axiosClient.post("/password/request-reset", {
      email,
    });

    return response.data;
  },

  verifyCode: async ({ email, code }) => {
    const response = await axiosClient.post("/password/verify-code", {
      email,
      code,
    });

    return response.data;
  },

  resetPassword: async ({
    email,
    code,
    newPassword,
    confirmNewPassword,
  }) => {
    const response = await axiosClient.put("/password/reset-password", {
      email,
      code,
      newPassword,
      confirmNewPassword,
    });

    return response.data;
  },
};
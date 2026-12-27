import axiosClient from "./axiosClient";

export const paymentApi = {
  createVnpayPayment: async (orderId) => {
    const response = await axiosClient.post("/payments/vnpay/create", {
      orderId,
    });

    return response.data;
  },
};
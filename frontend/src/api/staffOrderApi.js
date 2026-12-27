import axiosClient from "./axiosClient";

export const staffOrderApi = {
  getCommerceReview: async(page=1)=>(await axiosClient.get("/staff/commerce-review",{params:{page}})).data,
  confirmReturn: async(id,note)=>(await axiosClient.post("/staff/orders/"+id+"/return",{note,wholeOrderResellable:true})).data,
  classifyLegacy: async(id,data)=>(await axiosClient.post("/staff/orders/"+id+"/classify",data)).data,
  retrySettlement: async(id)=>(await axiosClient.post("/staff/orders/"+id+"/retry-settlement")).data,
  cancelCaptured: async(id,note)=>(await axiosClient.post("/staff/orders/"+id+"/cancel-captured",{note})).data,
  getCompletionSummary: async () => {
    const response = await axiosClient.get("/staff/overview/completion-summary");
    return response.data;
  },

  getOrders: async (params = {}) => {
    const response = await axiosClient.get("/staff/orders", {
      params,
    });

    return response.data;
  },

  getOrderDetail: async (orderId) => {
    const response = await axiosClient.get(`/staff/orders/${orderId}`);

    return response.data;
  },

  updateOrderStatus: async (orderId, status, codPaymentReceived = false) => {
    const response = await axiosClient.patch(`/staff/orders/${orderId}/status`, {
      status,
      ...(codPaymentReceived && { codPaymentReceived: true }),
    });

    return response.data;
  },
};
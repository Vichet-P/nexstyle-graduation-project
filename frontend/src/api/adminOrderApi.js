import { staffOrderApi } from "./staffOrderApi";

export const adminOrderApi = {
  getOrders: staffOrderApi.getOrders,
  getOrderDetail: staffOrderApi.getOrderDetail,
};

import axiosClient from "./axiosClient";
export const visualIndexApi = {
  status: signal => axiosClient.get("/admin/visual-search", { signal }).then(r => r.data),
  refresh: () => axiosClient.post("/admin/visual-search/refresh", {}).then(r => r.data),
};

import axiosClient from "./axiosClient";

export const staffScheduleApi = {
  getMySchedules: async () => {
    const response = await axiosClient.get("/staff-schedules/me");
    return response.data;
  },

  getSchedules: async () => {
    const response = await axiosClient.get("/staff-schedules");
    return response.data;
  },

  getStaffSchedules: async (staffId) => {
    const response = await axiosClient.get(`/staff-schedules/${staffId}`);
    return response.data;
  },

  createSchedule: async (payload) => {
    const response = await axiosClient.post("/staff-schedules", payload);
    return response.data;
  },

  updateSchedule: async (id, payload) => {
    const response = await axiosClient.patch(`/staff-schedules/${id}`, payload);
    return response.data;
  },

  deleteSchedule: async (id) => {
    const response = await axiosClient.delete(`/staff-schedules/${id}`);
    return response.data;
  },
};

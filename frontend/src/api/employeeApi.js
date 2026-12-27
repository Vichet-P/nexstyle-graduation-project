import axiosClient from "./axiosClient";

export const employeeApi = {
  getEmployees: async () => {
    const response = await axiosClient.get("/employees");
    return response.data;
  },

  createEmployee: async (payload) => {
    const response = await axiosClient.post("/employees", payload);
    return response.data;
  },

  updateEmployee: async (id, payload) => {
    const response = await axiosClient.patch(`/employees/${id}`, payload);
    return response.data;
  },

  updateEmployeeStatus: async (id, isActive) => {
    const response = await axiosClient.patch(`/employees/${id}/status`, {
      isActive,
    });
    return response.data;
  },

  resetEmployeePassword: async (id, newPassword) => {
    const response = await axiosClient.patch(`/employees/${id}/reset-password`, {
      newPassword,
    });
    return response.data;
  },

  getPermissions: async () => {
    const response = await axiosClient.get("/employees/permissions");
    return response.data;
  },

  getEmployeePermissions: async (id) => {
    const response = await axiosClient.get(`/employees/${id}/permissions`);
    return response.data;
  },

  assignPermission: async (userId, permissionId) => {
    const response = await axiosClient.post("/employees/permissions/assign", {
      userId,
      permissionId,
    });
    return response.data;
  },

  removePermission: async (userId, permissionId) => {
    const response = await axiosClient.delete("/employees/permissions/remove", {
      data: {
        userId,
        permissionId,
      },
    });
    return response.data;
  },
};

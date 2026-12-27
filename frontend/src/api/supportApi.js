import axiosClient from "./axiosClient";

async function send(path, fields) {
  const response = await axiosClient.post(path, fields);
  return response.data;
}

export const supportApi = {
  submitContactForm: data => send("/support", data),

  getMyTickets: async () => {
    const response = await axiosClient.get("/support/my-tickets");
    return response.data;
  },

  getMyTicketDetail: async (ticketId) => {
    const response = await axiosClient.get(`/support/my-tickets/${ticketId}`);
    return response.data;
  },

  replyToMyTicket: (id, replyText) => send("/support/my-tickets/" + id + "/reply", { replyText }),

  getTickets: async () => {
    const response = await axiosClient.get("/staff/support");
    return response.data;
  },

  getMessages: async () => {
    const response = await axiosClient.get("/staff/support");
    return response.data;
  },

  getTicketDetail: async (ticketId) => {
    const response = await axiosClient.get(`/staff/support/${ticketId}`);
    return response.data;
  },

  replyToTicket: (id, replyText) => send("/staff/support/" + id + "/reply", { replyText }),

  updateTicketStatus: async (ticketId, status) => {
    const response = await axiosClient.patch(`/staff/support/${ticketId}/status`, {
      status,
    });
    return response.data;
  },
};

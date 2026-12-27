import { BUSINESS_TIME_ZONE } from "../../../utils/businessTime";
export const supportStatuses = [
  "ALL",
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
];

export const supportStatusLabels = {
  ALL: "All",
  OPEN: "Open",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const priorityLabels = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

export const formatSupportDate = (value) => {
  if (!value) return "N/A";
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const normalizeSupportTickets = (response) => {
  const tickets =
    response?.tickets ||
    response?.messages ||
    response?.data?.tickets ||
    response?.data?.messages ||
    [];

  return tickets.map(normalizeSupportTicket);
};

export const normalizeSupportTicket = (ticket) => {
  const status = ticket.status || (ticket.isRead ? "RESOLVED" : "OPEN");
  const priority = ticket.priority || "NORMAL";
  const updatedAt =
    ticket.updatedAt || ticket.repliedAt || ticket.lastUpdatedAt || ticket.createdAt;

  return {
    ...ticket,
    status,
    priority,
    isReadByStaff: ticket.isReadByStaff ?? ticket.isRead ?? false,
    updatedAt,
    conversation: buildConversation(ticket),
  };
};

export const buildConversation = (ticket) => {
  if (Array.isArray(ticket?.conversation) && ticket.conversation.length) {
    return ticket.conversation;
  }

  const conversation = [
    {
      id: `customer-${ticket.id}`,
      senderType: "CUSTOMER",
      senderName: ticket.name || "Customer",
      message: ticket.message || "",
      createdAt: ticket.createdAt,
    },
  ];

  if (ticket.staffReply) {
    conversation.push({
      id: `staff-${ticket.id}`,
      senderType: "STAFF",
      senderName: "Staff",
      message: ticket.staffReply,
      createdAt: ticket.repliedAt || ticket.updatedAt,
    });
  }

  return conversation;
};

export const getTicketCounts = (tickets) => ({
  open: tickets.filter((ticket) => ticket.status === "OPEN").length,
  inProgress: tickets.filter((ticket) => ticket.status === "IN_PROGRESS").length,
  resolved: tickets.filter((ticket) => ticket.status === "RESOLVED").length,
  unread: tickets.filter((ticket) => !ticket.isReadByStaff).length,
});

export const filterSupportTickets = ({ tickets, statusFilter, search }) => {
  const query = String(search || "").trim().toLowerCase();

  return tickets.filter((ticket) => {
    const matchesStatus =
      statusFilter === "ALL" || ticket.status === statusFilter;

    if (!matchesStatus) return false;
    if (!query) return true;

    return [
      ticket.id,
      ticket.name,
      ticket.email,
      ticket.subject,
      ticket.message,
      ticket.status,
      ticket.priority,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });
};

export const getStatusClass = (status) => {
  if (status === "OPEN") return "bg-amber-50 text-amber-700 ring-amber-100";
  if (status === "IN_PROGRESS") return "bg-blue-50 text-blue-700 ring-blue-100";
  if (status === "RESOLVED") return "bg-emerald-50 text-emerald-700 ring-emerald-100";
  if (status === "CLOSED") return "bg-gray-100 text-gray-700 ring-gray-200";

  return "bg-gray-50 text-gray-700 ring-gray-100";
};

export const getPriorityClass = (priority) => {
  if (priority === "URGENT") return "bg-red-50 text-red-700 ring-red-100";
  if (priority === "HIGH") return "bg-rose-50 text-rose-700 ring-rose-100";
  if (priority === "NORMAL") return "bg-blue-50 text-blue-700 ring-blue-100";

  return "bg-gray-50 text-gray-700 ring-gray-100";
};

export const getMessagePreview = (message, maxLength = 110) => {
  const text = String(message || "").trim();

  if (text.length <= maxLength) return text || "No message";

  return `${text.slice(0, maxLength).trim()}...`;
};

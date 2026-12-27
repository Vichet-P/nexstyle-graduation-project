import prisma from "../config/prisma.js";
import {
  broadcastToStaffService,
  notifySupportConversationOwner,
} from "./notification.service.js";

const VALID_SUPPORT_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
];

const normalizeText = (value) => {
  if (!value || typeof value !== "string") return "";
  return value.trim();
};

const normalizeStatus = (value) => {
  if (!value || typeof value !== "string") return "";
  return value.trim().toUpperCase();
};

const derivePriority = ({ subject = "", message = "" }) => {
  const combined = `${subject} ${message}`.toLowerCase();

  if (
    combined.includes("urgent") ||
    combined.includes("complaint") ||
    combined.includes("refund") ||
    combined.includes("failed payment")
  ) {
    return "HIGH";
  }

  if (
    combined.includes("order") ||
    combined.includes("delivery") ||
    combined.includes("payment") ||
    combined.includes("cancel")
  ) {
    return "NORMAL";
  }

  return "LOW";
};

const getEffectiveStatus = (message) => {
  if (message.status) return message.status;
  return message.isRead ? "RESOLVED" : "OPEN";
};

const buildConversation = (ticket) => {
  const conversation = [
    {
      id: `initial-${ticket.id}`,
      senderType: "CUSTOMER",
      senderName: ticket.name || ticket.user?.name || "Customer",
      message: ticket.message,
      createdAt: ticket.createdAt,
    },
  ];

  if (Array.isArray(ticket.replies)) {
    ticket.replies.forEach((reply) => {
      const isStaffReply = Boolean(reply.staffId);
      conversation.push({
        id: `${isStaffReply ? "staff" : "customer"}-${reply.id}`,
        senderType: isStaffReply ? (reply.staff?.role || "STAFF") : "CUSTOMER",
        senderName: isStaffReply
          ? reply.staff?.name || "Staff"
          : ticket.name || ticket.user?.name || "Customer",
        message: reply.message,
        createdAt: reply.createdAt,
      });
    });
  } else if (ticket.staffReply) {
    conversation.push({
      id: `staff-reply-${ticket.id}`,
      senderType: "STAFF",
      senderName: "Staff",
      message: ticket.staffReply,
      createdAt: ticket.repliedAt || ticket.updatedAt || ticket.createdAt,
    });
  }

  return conversation;
};

const normalizeSupportTicket = (ticket) => {
  const status = getEffectiveStatus(ticket);
  const replies = Array.isArray(ticket.replies) ? ticket.replies : [];
  const latestReply = replies[replies.length - 1];
  const latestStaffReply = [...replies]
    .reverse()
    .find((reply) => reply.staffId);

  return {
    ...ticket,
    submissionKey: undefined,
    replies: replies.map(reply => ({ ...reply, submissionKey: undefined })),
    status,
    priority: ticket.priority || derivePriority(ticket),
    isReadByStaff: ticket.isReadByStaff ?? ticket.isRead,
    staffReply: latestStaffReply?.message || ticket.staffReply || null,
    updatedAt:
      ticket.updatedAt ||
      latestReply?.createdAt ||
      ticket.repliedAt ||
      ticket.createdAt,
    conversation: buildConversation(ticket),
  };
};

const getSupportTicketInclude = () => ({
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  },
  replies: {
    orderBy: {
      createdAt: "asc",
    },
    include: {
      staff: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  },
});

const appendSupportReply = async (db, {
  messageId,
  replyText,
  staffId = null,
  senderType,
  userId = null,
}) => {
  const cleanReply = normalizeText(replyText);

  if (!cleanReply) throw new Error("INVALID_INPUT");

  await db.$queryRaw`SELECT id FROM SupportMessage WHERE id = ${Number(messageId)} FOR UPDATE`;
  const supportMsg = await db.supportMessage.findFirst({
    where: {
      id: Number(messageId),
      ...(userId ? { userId: Number(userId) } : {}),
    },
  });

  if (!supportMsg) throw new Error("MESSAGE_NOT_FOUND");
  if (supportMsg.status === "CLOSED") throw new Error("TICKET_CLOSED");

  const reply = await db.supportReply.create({
    data: {
      supportMessageId: Number(messageId),
      staffId: staffId ? Number(staffId) : null,
      message: cleanReply,
    },
    include: {
      staff: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });

  const nextStatus =
    senderType === "CUSTOMER"
      ? "OPEN"
      : supportMsg.status === "RESOLVED" || supportMsg.status === "CLOSED"
        ? supportMsg.status
        : "IN_PROGRESS";

  const updatedTicket = await db.supportMessage.update({
    where: { id: Number(messageId) },
    data: {
      isReadByStaff: senderType === "CUSTOMER" ? false : true,
      repliedAt: reply.createdAt,
      status: nextStatus,
      staffReply:
        senderType === "STAFF" ? cleanReply : supportMsg.staffReply || null,
    },
    include: getSupportTicketInclude(),
  });

  return { reply: {...reply, submissionKey: undefined}, supportMsg, ticket: normalizeSupportTicket(updatedTicket) };
};

function messagePreview(text) {
  return Array.from(text).slice(0, 150).join("");
}

export const submitContactFormService = async (
  userId,
  { subject, message },
) => prisma.$transaction(async db => {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true },
  });

  if (!user) throw new Error("USER_NOT_FOUND");

  const ticket = await db.supportMessage.create({
    data: {
      userId,
      name: user.name,
      email: user.email,
      subject,
      message,
      priority: derivePriority({ subject, message }),
    },
    include: getSupportTicketInclude(),
  });

  await broadcastToStaffService(
    "New support ticket",
    messagePreview(message),
    {
      type: "SUPPORT_CREATED",
      actionUrl: `/staff/support/${ticket.id}`,
      entityType: "SUPPORT",
      entityId: ticket.id,
    }, db, userId,
  );

  return normalizeSupportTicket(ticket);
});

export const getAllMessagesService = async () => {
  const messages = await prisma.supportMessage.findMany({
    orderBy: { updatedAt: "desc" },
    include: getSupportTicketInclude(),
  });

  return messages.map(normalizeSupportTicket);
};

export const getMySupportMessagesService = async (userId) => {
  const messages = await prisma.supportMessage.findMany({
    where: { userId: Number(userId) },
    orderBy: { updatedAt: "desc" },
    include: getSupportTicketInclude(),
  });

  return messages.map(normalizeSupportTicket);
};

export const getSupportTicketDetailService = async (messageId) => {
  const supportMsg = await prisma.supportMessage.findUnique({
    where: { id: Number(messageId) },
    include: getSupportTicketInclude(),
  });

  if (!supportMsg) throw new Error("MESSAGE_NOT_FOUND");

  if (!supportMsg.isReadByStaff) {
    const updated = await prisma.supportMessage.update({
      where: { id: Number(messageId) },
      data: {
        isReadByStaff: true,
        status: supportMsg.status === "OPEN" ? "IN_PROGRESS" : supportMsg.status,
      },
      include: getSupportTicketInclude(),
    });

    return normalizeSupportTicket(updated);
  }

  return normalizeSupportTicket(supportMsg);
};

export const getMySupportTicketDetailService = async (messageId, userId) => {
  const supportMsg = await prisma.supportMessage.findFirst({
    where: {
      id: Number(messageId),
      userId: Number(userId),
    },
    include: getSupportTicketInclude(),
  });

  if (!supportMsg) throw new Error("MESSAGE_NOT_FOUND");

  return normalizeSupportTicket(supportMsg);
};

export const replyToSupportMessageService = async (
  messageId,
  replyText,
  staffId,
) => prisma.$transaction(async db => {
  const { reply, supportMsg, ticket } = await appendSupportReply(db, {
    messageId,
    replyText,
    staffId,
    senderType: "STAFF",
  });

  if (supportMsg.userId !== staffId) await notifySupportConversationOwner(supportMsg, reply.message, db);

  return {
    deliveryMethod: ticket.userId
      ? "IN_APP_NOTIFICATION"
      : "EXTERNAL_EMAIL",
    email: ticket.email,
    reply,
    ticket,
  };
});

export const replyToMySupportMessageService = async (
  messageId,
  replyText,
  userId,
) => prisma.$transaction(async db => {
  const { reply, ticket } = await appendSupportReply(db, {
    messageId,
    replyText,
    senderType: "CUSTOMER",
    userId,
  });

  await broadcastToStaffService(
    "Customer replied to support ticket",
    messagePreview(reply.message),
    {
      type: "SUPPORT_REPLIED",
      actionUrl: `/staff/support/${ticket.id}`,
      entityType: "SUPPORT",
      entityId: ticket.id,
    }, db, userId,
  );

  return {
    reply,
    ticket,
  };
});

export const updateSupportTicketStatusService = async (messageId, status) => {
  const nextStatus = normalizeStatus(status);

  if (!VALID_SUPPORT_STATUSES.includes(nextStatus)) {
    throw new Error("INVALID_SUPPORT_STATUS");
  }

  const supportMsg = await prisma.supportMessage.findUnique({
    where: { id: Number(messageId) },
  });

  if (!supportMsg) throw new Error("MESSAGE_NOT_FOUND");

  const updatedTicket = await prisma.supportMessage.update({
    where: { id: Number(messageId) },
    data: {
      status: nextStatus,
      isRead: nextStatus === "OPEN" ? supportMsg.isRead : true,
      isReadByStaff: nextStatus !== "OPEN",
    },
    include: getSupportTicketInclude(),
  });

  return normalizeSupportTicket(updatedTicket);
};

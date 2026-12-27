import {
  submitContactFormService,
  getAllMessagesService,
  getMySupportMessagesService,
  getSupportTicketDetailService,
  getMySupportTicketDetailService,
  replyToSupportMessageService,
  replyToMySupportMessageService,
  updateSupportTicketStatusService,
} from "../services/support.service.js";

// CENTRALIZED ERROR HANDLER FOR SUPPORT
const handleSupportError = (res, error) => {
  const errorMessages = {
    JSON_REQUIRED: { status: 415, message: "Send support messages as JSON." },
    MESSAGE_NOT_FOUND: { status: 404, message: "Message not found." },
    INVALID_INPUT: {
      status: 400,
      message: "Missing required fields.",
    },
    INVALID_SUPPORT_STATUS: {
      status: 400,
      message: "Invalid support ticket status.",
    },
    TICKET_CLOSED: {
      status: 409,
      message: "This ticket is closed and cannot be replied to.",
    },
  };

  const handler = errorMessages[error.message];

  if (handler) {
    return res
      .status(handler.status)
      .json({ success: false, message: handler.message });
  }

  console.error("[Support Controller Error]:", error);
  return res
    .status(500)
    .json({ success: false, message: "Internal server error." });
};

export const submitContactForm = async (req, res) => {
  try {
    if (!req.is("application/json")) throw new Error("JSON_REQUIRED");
    const { subject, message = "" } = req.body ?? {};

    // Validate inputs
    if (typeof subject !== "string" || !subject.trim() || subject.length > 191 || typeof message !== "string" || !message.trim()) {
      throw new Error("INVALID_INPUT");
    }

    // Pass only the data needed, user info is handled in service
    const ticket = await submitContactFormService(req.user.id, { subject: subject.trim(), message: message.trim() });

    return res.status(201).json({
      success: true,
      message: "Message submitted. Our staff will reply to you soon.",
      ticket,
    });
  } catch (error) {
    return handleSupportError(res, error);
  }
};

export const getAllMessages = async (req, res) => {
  try {
    const messages = await getAllMessagesService();
    return res.status(200).json({ success: true, messages });
  } catch (error) {
    return handleSupportError(res, error);
  }
};

export const getMySupportMessages = async (req, res) => {
  try {
    const tickets = await getMySupportMessagesService(req.user.id);
    return res.status(200).json({ success: true, tickets });
  } catch (error) {
    return handleSupportError(res, error);
  }
};

export const getSupportTicketDetail = async (req, res) => {
  try {
    const { id } = req.params;

    if (isNaN(Number(id))) {
      return res.status(400).json({ success: false, message: "Invalid ID." });
    }

    const ticket = await getSupportTicketDetailService(id);
    return res.status(200).json({ success: true, ticket });
  } catch (error) {
    return handleSupportError(res, error);
  }
};

export const getMySupportTicketDetail = async (req, res) => {
  try {
    const { id } = req.params;

    if (isNaN(Number(id))) {
      return res.status(400).json({ success: false, message: "Invalid ID." });
    }

    const ticket = await getMySupportTicketDetailService(id, req.user.id);
    return res.status(200).json({ success: true, ticket });
  } catch (error) {
    return handleSupportError(res, error);
  }
};

export const replyToSupportMessage = async (req, res) => {
  try {
    const { id } = req.params;
    if (!req.is("application/json")) throw new Error("JSON_REQUIRED");
    const { replyText = "" } = req.body ?? {};

    if (isNaN(Number(id))) {
      return res.status(400).json({ success: false, message: "Invalid ID." });
    }

    if (typeof replyText !== "string" || !replyText.trim()) {
      throw new Error("INVALID_INPUT");
    }

    const result = await replyToSupportMessageService(id, replyText, req.user.id);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleSupportError(res, error);
  }
};

export const replyToMySupportMessage = async (req, res) => {
  try {
    const { id } = req.params;
    if (!req.is("application/json")) throw new Error("JSON_REQUIRED");
    const { replyText = "" } = req.body ?? {};

    if (isNaN(Number(id))) {
      return res.status(400).json({ success: false, message: "Invalid ID." });
    }

    if (typeof replyText !== "string" || !replyText.trim()) {
      throw new Error("INVALID_INPUT");
    }

    const result = await replyToMySupportMessageService(id, replyText, req.user.id);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleSupportError(res, error);
  }
};

export const updateSupportTicketStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (isNaN(Number(id))) {
      return res.status(400).json({ success: false, message: "Invalid ID." });
    }

    const ticket = await updateSupportTicketStatusService(id, status);
    return res.status(200).json({ success: true, ticket });
  } catch (error) {
    return handleSupportError(res, error);
  }
};

import prisma from "../config/prisma.js";

const DEFAULT_NOTIFICATION_TYPE = "GENERAL";
// Use the same classification for distribution and the list/read predicates.
// A nullable field needs an explicit NULL alternative when negated in SQL.
function operationalPolicy(entity, types, modulePath, ...permissions) {
  const paths = ["/staff/", "/admin/"].map(base => base + modulePath);
  const prefixes = paths.flatMap(path => ["/", "?", "#"].map(separator => path + separator));
  const nonOperationalDestination = {
    OR: [
      { actionUrl: null },
      { NOT: { OR: [
        ...paths.map(actionUrl => ({ actionUrl })),
        ...prefixes.map(startsWith => ({ actionUrl: { startsWith } })),
      ] } },
    ],
  };
  const operators = {
    isActive: true,
    OR: [
      { role: "ADMIN" },
      { role: "STAFF", permissions: { some: { permission: { name: { in: permissions } } } } },
    ],
  };
  return {
    operators,
    matches({ type, entityType, actionUrl }) {
      const destination = String(actionUrl ?? "").trim().toLowerCase();
      return types.includes(type) || String(entityType ?? "").trim().toUpperCase() === entity
        || paths.includes(destination) || prefixes.some(prefix => destination.startsWith(prefix));
    },
    nonOperationalDestination,
    visible: [
      { type: { notIn: types }, AND: [
        { OR: [{ entityType: null }, { entityType: { not: entity } }] },
        nonOperationalDestination,
      ] },
      { user: { is: operators } },
    ],
  };
}

const support = operationalPolicy("SUPPORT", ["SUPPORT_CREATED", "SUPPORT_REPLIED"], "support", "MANAGE_SUPPORT");
const orders = operationalPolicy("ORDER", [
  "ORDER_CREATED", "ORDER_PAID", "ORDER_CANCELLED", "ORDER_STATUS_UPDATED",
], "orders", "MANAGE_ORDERS");

const inventory = operationalPolicy("INVENTORY", ["LOW_STOCK"], "inventory", "VIEW_INVENTORY", "MANAGE_INVENTORY");
const operations = [support, orders, inventory];

const buildNotificationData = ({
  userId,
  title,
  message,
  type = DEFAULT_NOTIFICATION_TYPE,
  actionUrl = null,
  entityType = null,
  entityId = null,
}) => ({
  userId: Number(userId),
  title: title.trim(),
  message: message.trim(),
  type,
  actionUrl,
  entityType,
  entityId: entityId ? Number(entityId) : null,
});

const notificationSelect = {
  id: true,
  title: true,
  message: true,
  type: true,
  actionUrl: true,
  entityType: true,
  entityId: true,
  isRead: true,
  createdAt: true,
};

function createNotification(payload, db = prisma) {
  return db.notification.create({
    data: buildNotificationData(payload),
    select: notificationSelect,
  });
}

export function requireManualNotification(payload) {
  if (support.matches(payload) || orders.matches(payload)) {
    throw new Error("OPERATIONAL_NOTIFICATION_REQUIRES_WORKFLOW");
  }
}

export async function createNotificationService(payload) {
  requireManualNotification(payload);
  return createNotification(payload);
}

// Ticket subjects and replies can exceed Notification's VARCHAR(191).
function notificationPreview(text) {
  const chars = Array.from(text);
  return chars.length <= 191 ? text : chars.slice(0, 190).join("") + "\u2026";
}

export async function notifySupportConversationOwner(ticket, message, db = prisma) {
  if (!ticket.userId) return;

  const owner = await db.user.findFirst({
    where: { id: ticket.userId, OR: [{ role: "CUSTOMER" }, support.operators] },
    select: { id: true },
  });
  if (!owner) return;

  return createNotification({
    userId: owner.id,
    title: notificationPreview(`Support Reply: ${ticket.subject}`),
    message: notificationPreview(message),
    type: "SUPPORT_REPLIED",
    actionUrl: "/support",
    entityType: "SUPPORT",
    entityId: ticket.id,
  }, db);
}

async function notificationVisibility({ id, role }) {
  // Query the current grant on the notification's recipient as part of the
  // read/update, so a revoked grant cannot authorize later statements.
  const supportAccess = [...support.visible];
  const orderAccess = [...orders.visible];

  if (role === "CUSTOMER") {
    // Customers retain their own customer-facing receipts, never operator links.
    orderAccess.push({ user: { is: { role: "CUSTOMER", isActive: true } }, AND: [orders.nonOperationalDestination] });
    const ownedTickets = await prisma.supportMessage.findMany({
      where: { userId: id },
      select: { id: true },
    });
    if (ownedTickets.length) {
      supportAccess.push({
        user: { is: { role: "CUSTOMER", isActive: true } },
        type: "SUPPORT_REPLIED",
        entityId: { in: ownedTickets.map(ticket => ticket.id) },
        AND: [support.nonOperationalDestination],
      });
    }
  }

  return { userId: id, AND: [{ OR: supportAccess }, { OR: orderAccess }, { OR: inventory.visible }] };
}

export async function getMyNotificationsService(actor) {
  const notifications = await prisma.notification.findMany({
    where: await notificationVisibility(actor),
    select: notificationSelect,
    orderBy: { createdAt: "desc" },
  });

  // The feed is unpaginated. Count the same authorized snapshot we return.
  const unreadCount = notifications.filter(notification => !notification.isRead).length;
  return { notifications, unreadCount };
}

export async function markNotificationReadService(notificationId, actor) {
  const result = await prisma.notification.updateMany({
    where: { ...await notificationVisibility(actor), id: Number(notificationId) },
    data: { isRead: true },
  });

  if (result.count === 0) throw new Error("NOTIFICATION_NOT_FOUND");
  return result;
}

export async function markAllNotificationsReadService(actor) {
  return prisma.notification.updateMany({
    where: { ...await notificationVisibility(actor), isRead: false },
    data: { isRead: true },
  });
}

export async function broadcastNotificationService(title, message, options = {}) {
  requireManualNotification(options);
  const users = await prisma.user.findMany({
    where: { role: "CUSTOMER" },
    select: { id: true },
  });

  return prisma.notification.createMany({
    data: users.map(user => buildNotificationData({ ...options, userId: user.id, title, message })),
  });
}

export async function broadcastToStaffService(title, message, options = {}, db = prisma, excludeUserId = null) {
  const staffMembers = await db.user.findMany({
    where: {
      ...(excludeUserId && { id: { not: excludeUserId } }),
      isActive: true, role: { in: ["STAFF", "ADMIN"] },
      AND: operations.filter(policy => policy.matches(options)).map(policy => policy.operators),
    },
    select: { id: true },
  });

  if (staffMembers.length === 0) return { count: 0 };
  return db.notification.createMany({
    data: staffMembers.map(staff => buildNotificationData({ ...options, userId: staff.id, title, message })),
  });
}

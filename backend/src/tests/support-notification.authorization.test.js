import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { bodyParsers, bodyError } from "../middlewares/body-limits.js";

// Evaluate the subset of Prisma filters used by these routes against in-memory tables.
function matches(row, where) {
  return Object.entries(where).every(([key, condition]) => {
    if (key === "OR") return condition.some(filter => matches(row, filter));
    if (key === "AND") return condition.every(filter => matches(row, filter));
    if (key === "NOT") return !matches(row, condition);
    const value = row[key];
    if (condition === null || typeof condition !== "object") return value === condition;
    if ("in" in condition) return condition.in.includes(value);
    if ("notIn" in condition) return value != null && !condition.notIn.includes(value);
    if ("not" in condition) return value != null && value !== condition.not;
    if ("startsWith" in condition) return typeof value === "string" && value.startsWith(condition.startsWith);
    if ("is" in condition) return value != null && matches(value, condition.is);
    if ("some" in condition) return value.some(item => matches(item, condition.some));
    return value != null && matches(value, condition);
  });
}

const selectFields = (row, select) => select
  ? Object.fromEntries(Object.keys(select).map(key => [key, row[key]]))
  : { ...row };
const grant = name => ({ permission: { name } });

test("support notification authorization through the existing routes", async t => {
  const user = (id, role, isActive = true, permissions = []) => ({
    id, role, isActive, permissions, name: "Fixture account " + id,
    email: `fixture-${id}@example.test`, password: randomUUID(),
  });
  const admin = user(1, "ADMIN");
  const operator = user(2, "STAFF", true, [grant("MANAGE_SUPPORT")]);
  const otherStaff = user(3, "STAFF", true, [grant("MANAGE_ORDERS")]);
  const disabledStaff = user(4, "STAFF", false, [grant("MANAGE_SUPPORT"), grant("MANAGE_ORDERS")]);
  const disabledAdmin = user(5, "ADMIN", false);
  const customer = user(6, "CUSTOMER");
  const otherCustomer = user(7, "CUSTOMER", true, [grant("MANAGE_SUPPORT")]);
  const accounts = [admin, operator, otherStaff, disabledStaff, disabledAdmin, customer, otherCustomer];
  const notifications = [];
  const tickets = [];
  const replies = [];
  let beforeNotificationQuery;

  function insertNotification(data) {
    const id = notifications.length + 1;
    const row = { type: "GENERAL", entityType: null, actionUrl: null, entityId: null,
      title: "Fixture notification", message: "Fixture content", isRead: false,
      createdAt: new Date(Date.UTC(2026, 11, 6, 0, 0, id)), ...data, id };
    notifications.push(row);
    return row;
  }

  function withUser(notification) {
    return { ...notification, user: accounts.find(account => account.id === notification.userId) };
  }

  function notificationQuery(where) {
    const beforeQuery = beforeNotificationQuery;
    beforeNotificationQuery = undefined;
    beforeQuery?.();
    return notifications.filter(row => matches(withUser(row), where));
  }

  function findTicket(where) {
    const row = tickets.find(ticket => matches(ticket, where));
    if (!row) return null;
    return { ...row, replies: replies.filter(reply => reply.supportMessageId === row.id) };
  }

  // Inject all used delegates before importing any application module.
  globalThis.prisma = {
    $transaction: fn => fn(globalThis.prisma),
    $queryRaw: async () => [],
    user: {
      findUnique: async ({ where, select }) => {
        const row = accounts.find(account => matches(account, where));
        return row ? selectFields(row, select) : null;
      },
      findFirst: async ({ where, select }) => {
        const row = accounts.find(account => matches(account, where));
        return row ? selectFields(row, select) : null;
      },
      findMany: async ({ where, select }) => accounts
        .filter(account => matches(account, where)).map(account => selectFields(account, select)),
    },
    staffPermission: {
      findMany: async ({ where }) => accounts.find(account => account.id === where.userId).permissions,
    },
    notification: {
      create: async ({ data, select }) => selectFields(insertNotification(data), select),
      createMany: async ({ data }) => ({ count: data.map(insertNotification).length }),
      findMany: async ({ where, select, orderBy }) => {
        assert.deepEqual(orderBy, { createdAt: "desc" });
        return notificationQuery(where).sort((a, b) => b.createdAt - a.createdAt).map(row => selectFields(row, select));
      },
      updateMany: async ({ where, data }) => {
        const rows = notificationQuery(where);
        for (const row of rows) Object.assign(row, data);
        return { count: rows.length };
      },
    },
    supportMessage: {
      findMany: async ({ where, select }) => tickets.filter(ticket => matches(ticket, where)).map(row => selectFields(row, select)),
      findFirst: async ({ where }) => findTicket(where),
      findUnique: async ({ where }) => findTicket(where),
      create: async ({ data }) => {
        const id = tickets.length + 1;
        tickets.push({ ...data, id, status: "OPEN", isRead: false, isReadByStaff: false,
          createdAt: new Date(), updatedAt: new Date() });
        return findTicket({ id });
      },
      update: async ({ where, data }) => {
        Object.assign(tickets.find(row => matches(row, where)), data);
        return findTicket(where);
      },
    },
    supportReply: {
      create: async ({ data }) => {
        const staff = accounts.find(account => account.id === data.staffId);
        const reply = { ...data, id: replies.length + 1, createdAt: new Date(), staff: staff ? { name: staff.name } : null };
        replies.push(reply);
        return reply;
      },
    },
  };

  process.env.JWT_SECRET = randomUUID();
  const { default: notificationRouter } = await import("../routes/notification.routes.js");
  const { default: supportRouter } = await import("../routes/support.routes.js");
  const { generateAccessToken, passwordVersion } = await import("../utils/jwt.js");
  const { updateSupportTicketStatusService } = await import("../services/support.service.js");
  const app = express();
  app.use(...bodyParsers);
  app.use(bodyError);
  app.use("/notifications", notificationRouter);
  app.use("/support", supportRouter);
  app.use("/staff", (await import("../routes/staff.routes.js")).default);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;

  const tokens = new Map(accounts.map(account => [account.id, generateAccessToken({
    userId: account.id, sid: randomUUID(), pv: passwordVersion(account.password),
  })]));

  async function request(actor, path, { method = "GET", body, status = 200 } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(actor ? { Authorization: `Bearer ${tokens.get(actor.id)}` } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, path);
    return { data, headers: response.headers };
  }

  const feed = actor => request(actor, "/notifications");
  const mark = (actor, id, status = 200) => request(actor, `/notifications/${id}/read`, { method: "PATCH", body: {}, status });
  const markAll = actor => request(actor, "/notifications/read-all", { method: "PATCH", body: {} });
  const recipients = index => notifications.slice(index).map(row => row.userId);
  const visibleIds = response => response.data.notifications.map(row => row.id);
  let ticketId;
  let customerReplyNotice;
  let otherTicketId;

  await t.test("new tickets notify active ADMIN and STAFF with MANAGE_SUPPORT", async () => {
    const { data } = await request(customer, "/support", {
      method: "POST", status: 201, body: { subject: "Delivery question", message: "A synthetic ticket." },
    });
    ticketId = data.ticket.id;
    assert.equal(data.ticket.status, "OPEN");
    assert.equal(data.ticket.conversation.length, 1);
    assert.deepEqual(recipients(0), [admin.id, operator.id]);
    assert.ok(notifications.every(row => row.type === "SUPPORT_CREATED" && row.entityId === ticketId));
  });

  await t.test("customer reply follows the same distribution and preserves ownership", async () => {
    const path = `/support/my-tickets/${ticketId}/reply`;
    const start = notifications.length;
    const mockReply = { method: "POST", body: { replyText: "New synthetic detail." } };
    await request(otherCustomer, path, { ...mockReply, status: 404 });
    assert.equal(notifications.length, start);
    const { data } = await request(customer, path, mockReply);
    assert.equal(data.ticket.conversation.length, 2);
    assert.equal(data.ticket.isReadByStaff, false);
    assert.deepEqual(recipients(start), [admin.id, operator.id]);
    assert.ok(notifications.slice(start).every(row => row.type === "SUPPORT_REPLIED" && row.entityId === ticketId));
  });

  await t.test("staff replies notify only the conversation owner and preserve ticket permissions", async () => {
    const path = `/support/${ticketId}/reply`;
    const start = notifications.length;
    const mockReply = { method: "POST", body: { replyText: "Synthetic staff answer." } };
    await request(otherStaff, path, { ...mockReply, status: 403 });
    assert.equal(notifications.length, start);
    const { data } = await request(operator, path, mockReply);
    assert.equal(data.deliveryMethod, "IN_APP_NOTIFICATION");
    assert.equal(data.ticket.status, "IN_PROGRESS");
    assert.equal(data.ticket.conversation.at(-1).senderType, "STAFF");
    assert.deepEqual(recipients(start), [customer.id]);
    customerReplyNotice = notifications.at(-1);
    assert.equal(customerReplyNotice.actionUrl, "/support");
    assert.deepEqual(visibleIds(await feed(customer)), [customerReplyNotice.id]);
    assert.deepEqual(visibleIds(await feed(otherCustomer)), []);
  });

  await t.test("admin opens the same conversation, replies to its owner and resolves it", async () => {
    const path = "/staff/support/" + ticketId;
    await request(otherStaff, path, { status: 403 });
    await request(customer, path, { status: 403 });
    await request(otherCustomer, "/support/my-tickets/" + ticketId, { status: 404 });
    const start = notifications.length;
    for (const replyText of ["First detail", "Second detail"]) {
      await request(customer, "/support/my-tickets/" + ticketId + "/reply", { method: "POST", body: { replyText } });
    }
    assert.deepEqual(recipients(start), [admin.id, operator.id, admin.id, operator.id]);
    assert.equal((await request(admin, path)).data.ticket.isReadByStaff, true);
    assert.equal(notifications[start].isRead, false);
    const replyText = "Detailed reply. ".repeat(20).trim();
    const { data } = await request(admin, path + "/reply", { method: "POST", body: { replyText } });
    assert.equal(data.reply.staffId, admin.id);
    assert.deepEqual(recipients(start + 4), [customer.id]);
    assert.equal(notifications.at(-1).message.length, 191);
    await request(admin, path + "/status", { method: "PATCH", body: { status: "RESOLVED" } });
    const { data: { ticket } } = await request(customer, "/support/my-tickets/" + ticketId);
    assert.equal(ticket.conversation.at(-1).message, replyText);
    assert.equal(ticket.status, "RESOLVED");
  });

  await t.test("support accepts JSON text and rejects multipart, blank text and retired file routes", async () => {
    const before = { tickets: tickets.length, replies: replies.length, notifications: notifications.length };
    const deniedRequests = [
      [customer, "/support"],
      [customer, "/support/my-tickets/" + ticketId + "/reply"],
      [admin, "/staff/support/" + ticketId + "/reply"],
    ];
    for (const [actor, path] of deniedRequests) {
      const body = new FormData();
      body.set("subject", "Fixture");
      body.set("message", "Text in a multipart request");
      body.set("replyText", "Text in a multipart request");
      const response = await fetch(base + path, {
        method: "POST", headers: { Authorization: "Bearer " + tokens.get(actor.id) }, body,
      });
      assert.equal(response.status, 415);
    }
    await request(customer, "/support", { method: "POST", status: 400, body: { subject: "Fixture", message: "   " } });
    await request(admin, "/staff/support/" + ticketId + "/reply", { method: "POST", status: 400, body: { replyText: " " } });
    for (const [actor, path] of [
      [customer, "/support/my-tickets/" + ticketId + "/attachments/1"],
      [admin, "/staff/support/" + ticketId + "/attachments/1"],
    ]) {
      const response = await fetch(base + path, { headers: { Authorization: "Bearer " + tokens.get(actor.id) } });
      assert.equal(response.status, 404);
    }
    assert.deepEqual({ tickets: tickets.length, replies: replies.length, notifications: notifications.length }, before);
  });

  await t.test("status updates and closed replies add no unrelated notifications", async () => {
    const start = notifications.length;
    assert.equal((await updateSupportTicketStatusService(ticketId, "CLOSED")).status, "CLOSED");
    await request(admin, `/support/${ticketId}/reply`, { method: "POST", status: 409, body: { replyText: "Fixture." } });
    await request(customer, `/support/my-tickets/${ticketId}/reply`, { method: "POST", status: 409, body: { replyText: "Fixture." } });
    assert.equal(notifications.length, start);
  });

  await t.test("generic send and customer broadcast cannot route classified support alerts around the workflow", async () => {
    const start = notifications.length;
    const text = { title: "Fixture", message: "Fixture note." };
    for (const meta of [
      { type: "ORDER_PAID" },
      { entityType: "ORDER" },
      { actionUrl: "/admin/orders?orderId=12" },
      { actionUrl: "/staff/orders?search=12" },
      { type: "SUPPORT_REPLIED" },
      { entityType: "SUPPORT" },
      { actionUrl: `/staff/support/${ticketId}` },
      { actionUrl: "/staff/support?section=queue" },
    ]) {
      await request(otherStaff, "/notifications/send", {
        method: "POST", status: 400, body: { ...text, userId: otherStaff.id, ...meta },
      });
      await request(admin, "/notifications/broadcast", { method: "POST", status: 400, body: { ...text, ...meta } });
      await request(admin, "/notifications/notify-staff", { method: "POST", status: 400, body: { ...text, ...meta } });
    }
    assert.equal(notifications.length, start);
  });

  await t.test("order events require current MANAGE_ORDERS for delivery, listing, counts and updates", async () => {
    const { broadcastToStaffService } = await import("../services/notification.service.js");
    for (const type of ["ORDER_CREATED", "ORDER_PAID", "ORDER_CANCELLED", "ORDER_STATUS_UPDATED"]) {
      const start = notifications.length;
      await broadcastToStaffService("Order", "Fixture", { type });
      assert.deepEqual(recipients(start), [admin.id, otherStaff.id]);
    }
    const history = [
      insertNotification({ userId: otherStaff.id, entityType: "ORDER" }),
      insertNotification({ userId: otherStaff.id, actionUrl: "/staff/orders?search=1" }),
      insertNotification({ userId: otherStaff.id, actionUrl: "/admin/orders?orderId=1" }),
    ];
    const legacy = insertNotification({ userId: otherStaff.id, message: "Order text only" });
    assert.equal((await feed(otherStaff)).data.unreadCount, 8);
    beforeNotificationQuery = () => { otherStaff.permissions.length = 0; };
    await mark(otherStaff, history[0].id, 404);
    const restricted = await feed(otherStaff);
    assert.equal(restricted.data.unreadCount, 1);
    assert.deepEqual(visibleIds(restricted), [legacy.id]);
    assert.equal((await markAll(otherStaff)).data.updated, 1);
    assert.ok(history.every(row => !row.isRead));
    otherStaff.permissions.push(grant("MANAGE_ORDERS"));
    assert.equal((await feed(otherStaff)).data.unreadCount, 7);
    const receipt = insertNotification({ userId: customer.id, type: "ORDER_PAID", entityType: "ORDER", actionUrl: "/orders/1" });
    assert.ok(visibleIds(await feed(customer)).includes(receipt.id));
    await mark(otherCustomer, receipt.id, 404);
  });

  await t.test("inventory alerts require inventory access and personal general notices still work", async () => {
    const basic = { title: "Fixture", message: "Fixture note." };
    operator.permissions.push(grant("VIEW_INVENTORY"));
    otherStaff.permissions.push(grant("VIEW_NOTIFICATIONS"));
    const start = notifications.length;
    await request(admin, "/notifications/notify-staff", {
      method: "POST", status: 201, body: { ...basic, type: "LOW_STOCK", actionUrl: "/staff/inventory" },
    });
    assert.deepEqual(recipients(start), [1, 2]);
    const stockNotice = notifications.at(-1);
    assert.ok(visibleIds(await feed(operator)).includes(stockNotice.id));
    operator.permissions = operator.permissions.filter(assignment => assignment.permission.name !== "VIEW_INVENTORY");
    assert.ok(!visibleIds(await feed(operator)).includes(stockNotice.id));
    await mark(operator, stockNotice.id, 404);
    const ungranted = insertNotification({ userId: otherStaff.id, type: "LOW_STOCK" });
    assert.ok(!visibleIds(await feed(otherStaff)).includes(ungranted.id));
    await mark(otherStaff, ungranted.id, 404);
    for (const title of ["Promotion fixture", "Reward voucher fixture"]) {
      const start = notifications.length;
      const { data } = await request(admin, "/notifications/broadcast", {
        method: "POST", status: 201, body: { ...basic, title, actionUrl: "/sale" },
      });
      assert.equal(data.sent, 2);
      assert.deepEqual(recipients(start), [6, 7]);
    }
    await request(admin, "/notifications/send", {
      method: "POST", status: 201, body: { ...basic, userId: otherStaff.id, type: "GENERAL" },
    });
    assert.equal(notifications.at(-1).userId, otherStaff.id);
  });

  await t.test("visibility and unread counts use current grants and reliable historical metadata", async () => {
    const makeHistory = userId => [
      insertNotification({ userId, type: "SUPPORT_CREATED" }),
      insertNotification({ userId, type: "SUPPORT_REPLIED" }),
      insertNotification({ userId, entityType: "SUPPORT" }),
      insertNotification({ userId, actionUrl: `/staff/support/${ticketId}` }),
      insertNotification({ userId, actionUrl: "/staff/support" }),
      insertNotification({ userId, actionUrl: "/staff/support?tab=open" }),
      insertNotification({ userId, actionUrl: "/staff/support#queue", isRead: true }),
    ];
    const historical = makeHistory(operator.id);
    const ungrantedHistory = makeHistory(otherStaff.id);
    const legacyGeneral = insertNotification({ userId: operator.id, message: "Support text alone is not metadata." });
    const confusablePath = insertNotification({ userId: operator.id, actionUrl: "/staff/supporters" });
    const privileged = await feed(operator);
    assert.ok(historical.every(row => visibleIds(privileged).includes(row.id)));
    assert.equal(privileged.data.unreadCount, privileged.data.notifications.filter(row => !row.isRead).length);

    const adminFeed = await feed(admin);
    assert.ok(adminFeed.data.notifications.some(row => row.type === "SUPPORT_CREATED"));
    assert.equal(adminFeed.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(Object.keys(adminFeed.data).sort(), ["notifications", "success", "unreadCount"]);
    assert.ok(adminFeed.data.notifications.every(row => typeof row.isRead === "boolean" && !("userId" in row)));

    operator.permissions.length = 0;
    const restricted = await feed(operator);
    assert.ok(historical.every(row => !visibleIds(restricted).includes(row.id)));
    assert.ok(visibleIds(restricted).includes(legacyGeneral.id));
    assert.ok(visibleIds(restricted).includes(confusablePath.id));
    assert.ok(!restricted.data.notifications.some(row => row.type === "ORDER_PAID"));
    assert.equal(privileged.data.unreadCount - restricted.data.unreadCount,
      privileged.data.notifications.filter(row => !row.isRead && !visibleIds(restricted).includes(row.id)).length);
    assert.equal(restricted.data.unreadCount, restricted.data.notifications.filter(row => !row.isRead).length);
    const visibleIdsFromUnprivileged = visibleIds(await feed(otherStaff));
    assert.ok(ungrantedHistory.every(row => !visibleIdsFromUnprivileged.includes(row.id)));

    const alreadyVisible = visibleIds(restricted);
    assert.equal(alreadyVisible.includes(ungrantedHistory[0].id), false);
    const foreign = adminFeed.data.notifications.find(row => row.type === "SUPPORT_CREATED").id;
    await mark(operator, foreign, 404);
    for (const row of historical) await mark(operator, row.id, 404);
    assert.equal((await markAll(operator)).data.updated, restricted.data.unreadCount);
    assert.equal((await feed(operator)).data.unreadCount, 0);
    assert.equal(historical[0].isRead, false);
    assert.equal(legacyGeneral.isRead, true);

    operator.permissions.push(grant("MANAGE_SUPPORT"));
    await mark(operator, historical[0].id);
    assert.equal(historical[0].isRead, true);
    await mark(operator, foreign, 404);
    assert.ok((await markAll(operator)).data.updated > 0);
    assert.equal((await feed(operator)).data.unreadCount, 0);
  });

  await t.test("permission revoked before the notification update is evaluated", async () => {
    const pending = insertNotification({ userId: operator.id, type: "SUPPORT_CREATED" });
    beforeNotificationQuery = () => { operator.permissions.length = 0; };
    await mark(operator, pending.id, 404);
    assert.equal(pending.isRead, false);
  });

  await t.test("customer visibility and read operations retain only owned conversation replies", async () => {
    const { data } = await request(otherCustomer, "/support", {
      method: "POST", status: 201, body: { subject: "Other account ticket", message: "Fixture." },
    });
    otherTicketId = data.ticket.id;
    const mismatched = insertNotification({ userId: customer.id, type: "SUPPORT_REPLIED", entityId: otherTicketId, actionUrl: "/support" });
    const staffLink = insertNotification({ userId: customer.id, type: "SUPPORT_REPLIED", entityId: ticketId, actionUrl: "/staff/support/1" });
    const operational = insertNotification({ userId: customer.id, type: "SUPPORT_CREATED", entityId: ticketId });
    const ambiguous = insertNotification({ userId: customer.id, type: "SUPPORT_REPLIED", actionUrl: "/support" });
    const { data: scoped } = await feed(customer);
    const ids = scoped.notifications.map(row => row.id);
    assert.ok(ids.includes(customerReplyNotice.id));
    assert.ok(scoped.notifications.some(row => row.title === "Promotion fixture"));
    for (const hidden of [mismatched, staffLink, operational, ambiguous]) {
      assert.ok(!ids.includes(hidden.id));
      await mark(customer, hidden.id, 404);
    }
    await mark(otherCustomer, customerReplyNotice.id, 404);
    await mark(customer, customerReplyNotice.id);
    assert.equal((await markAll(customer)).data.updated, scoped.unreadCount - 1);
    assert.equal((await feed(customer)).data.unreadCount, 0);
    for (const hidden of [mismatched, staffLink, operational, ambiguous]) assert.equal(hidden.isRead, false);
  });

  await t.test("notification PATCH requests accept an empty JSON object and keep repeated reads idempotent", async () => {
    for (const account of [admin, operator, customer]) {
      const notification = insertNotification({ userId: account.id });
      const pending = (await feed(account)).data.unreadCount;
      const { data } = await request(account, `/notifications/${notification.id}/read`, {
        method: "PATCH", body: null, status: 400,
      });
      assert.equal(data.message, "Invalid request body");
      assert.equal(notification.isRead, false);

      await mark(account, notification.id);
      await mark(account, notification.id);
      const result = (await feed(account)).data;
      assert.equal(result.unreadCount, pending - 1);
      assert.equal(result.notifications.find(row => row.id === notification.id).isRead, true);
    }
  });

  await t.test("anonymous and disabled accounts cannot read or mark notifications", async () => {
    await request(null, "/notifications", { status: 401 });
    await request(disabledStaff, "/notifications", { status: 403 });
    await request(disabledAdmin, "/notifications/read-all", { method: "PATCH", status: 403 });
  });
});

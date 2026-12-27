import { Bell, CreditCard, MessageSquare, Package, TriangleAlert } from "lucide-react";
import { Link } from "react-router";
import { formatDate, getCustomerName, getPaymentClass, getStatusClass } from "../orders/staffOrders.helpers";

import { count, isWaiting, money } from "./overviewPresentation";

const label = value => typeof value === "string" && value ? value.toLowerCase().replaceAll("_", " ").replace(/^./, char => char.toUpperCase()) : "Unavailable";
const orderHref = order => `/staff/orders?orderId=${encodeURIComponent(order.id)}`;
const statusText = {
  forbidden: "Access restricted for this account.",
  error: "Could not load this section.",
  loading: "Loading…",
};

export function OverviewPanel({ title, link, action, note, children }) {
  return <section className="sov-panel" aria-label={title}>
    <header className="sov-panel-heading">
      <div><h2>{title}</h2>{note && <p>{note}</p>}</div>
      {link && <Link className="sov-link" to={link}>{action}</Link>}
    </header>
    {children}
  </section>;
}

export function OverviewState({ state, empty }) {
  return <p className="sov-state">{statusText[state] || empty}</p>;
}

export function Metric({ title, value, detail, link }) {
  return <article className="sov-panel sov-metric">
    <h2>{link ? <Link to={link} className="sov-link">{title}</Link> : title}</h2>
    <p className="sov-value">{value}</p>
    <p className="sov-muted">{detail}</p>
  </article>;
}

export function OrdersTable({ orders, name }) {
  return <div className="sov-table-scroll" role="region" aria-label={`${name} table`} tabIndex={0}>
    <table>
      <thead><tr>
        <th scope="col">Order</th><th scope="col">Fulfillment</th><th scope="col">Payment</th>
        <th scope="col">Total</th><th scope="col">Details</th>
      </tr></thead>
      <tbody>{orders.map(order => {
        const lines = order._count?.orderItems;
        return <tr key={order.id}>
          <th scope="row">
            <strong>#{order.id} · {getCustomerName(order)}</strong>
            <small>{label(order.deliveryMethod)} · {Number.isInteger(lines) && lines >= 0 ? `${count(lines)} order ${lines === 1 ? "line" : "lines"}` : "Line count unavailable"}</small>
          </th>
          <td><span className={`sov-badge ${getStatusClass(order.status)}`}>{label(order.status)}</span></td>
          <td>
            <span className={`sov-badge ${getPaymentClass(order.paymentStatus)}`}>{label(order.paymentStatus)}</span>
            {order.paymentMethod && <small>{order.paymentMethod}</small>}
          </td>
          <td className="sov-amount">{money(order.totalAmount)}</td>
          <td><Link className="sov-link" to={orderHref(order)} aria-label={`View order ${order.id}`}>View</Link></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function alertIcon(type) {
  if (type === "ORDER_PAID") return CreditCard;
  if (typeof type === "string" && type.startsWith("ORDER")) return Package;
  if (typeof type === "string" && type.startsWith("SUPPORT")) return MessageSquare;
  return type === "LOW_STOCK" ? TriangleAlert : Bell;
}

export function NotificationList({ notifications }) {
  return <ul className="sov-feed">
    {notifications.slice(0, 5).map(notification => {
      const Icon = alertIcon(notification.type);
      return <li key={notification.id}>
        <Icon size={16} aria-hidden="true" />
        <div>
          <strong>{notification.title || "Notification"}</strong>
          {notification.isRead === false && <span className="sov-badge sov-unread">Unread</span>}
          <p>{notification.message}</p>
          <small>{formatDate(notification.createdAt)}</small>
        </div>
      </li>;
    })}
  </ul>;
}

export function SupportList({ messages }) {
  return <ul className="sov-feed">
    {messages.slice(0, 5).map(message => <li key={message.id}>
      <MessageSquare size={16} aria-hidden="true" />
      <div>
        <strong>{message.subject || message.name || "Support message"}</strong>
        {isWaiting(message) && <span className="sov-badge sov-unread">Waiting</span>}
        {message.name && message.subject && <small className="sov-sender">{message.name}</small>}
        <p>{message.message}</p>
        <small>{formatDate(message.updatedAt || message.createdAt)}</small>
      </div>
    </li>)}
  </ul>;
}

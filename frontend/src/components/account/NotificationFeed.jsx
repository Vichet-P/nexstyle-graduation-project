import { BUSINESS_TIME_ZONE } from "../../utils/businessTime";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight, FiBell, FiCheck, FiCreditCard, FiGift, FiMessageCircle, FiPackage } from "react-icons/fi";

import { useNotification } from "../../hooks";

const dateFormat = new Intl.DateTimeFormat("vi-VN", { timeZone: BUSINESS_TIME_ZONE, dateStyle: "medium", timeStyle: "short" });

function typeIcon(notification) {
  const type = String(notification.type || "").toUpperCase();
  if (type.startsWith("REWARD")) return FiGift;
  if (type.startsWith("PAYMENT")) return FiCreditCard;
  if (type.startsWith("ORDER")) return FiPackage;
  if (type.startsWith("SUPPORT")) return FiMessageCircle;

  // Older notifications can have a general type even when they refer to an order or reward.
  const text = `${notification.title || ""} ${notification.message || ""}`.toLowerCase();
  if (/reward|voucher/.test(text)) return FiGift;
  if (/payment/.test(text)) return FiCreditCard;
  if (/order/.test(text)) return FiPackage;
  return FiBell;
}

export function NotificationFeed({ items, onMarkRead, marking, disabled }) {
  return (
    <ul className="sf-notification-feed">
      {items.map(notification => {
        const Icon = typeIcon(notification);
        const time = notification.createdAt ? new Date(notification.createdAt) : null;
        const validTime = time && Number.isFinite(time.getTime());
        const title = notification.title || "Notification";
        return (
          <li key={notification.id} className={`sf-notification-row${notification.isRead ? "" : " is-unread"}`}>
            <Icon className="sf-notification-type" aria-hidden="true" />
            <div className="sf-notification-copy">
              <div className="sf-notification-title">
                {!notification.isRead && <span className="sf-notification-dot"><span className="sr-only">Unread</span></span>}
                <p>{notification.type === "SUPPORT_REPLIED" && notification.actionUrl === "/support" && Number.isSafeInteger(notification.entityId) && notification.entityId > 0
                ? <Link to={"/support?ticketId=" + notification.entityId}>{title}</Link> : title}</p>
              </div>
              {notification.message && <p className="sf-notification-message">{notification.message}</p>}
              {validTime && <time dateTime={time.toISOString()}>{dateFormat.format(time)}</time>}
            </div>
            {!notification.isRead && onMarkRead && (
              <button type="button" className="sf-notification-mark" disabled={disabled}
                onClick={event => onMarkRead(notification.id, event)}
                aria-label={marking === notification.id ? `Marking ${title} as read` : `Mark ${title} as read`}
                title="Mark as read">
                <FiCheck aria-hidden="true" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function NotificationDropdown() {
  const { notifications, unreadCount, loaded, loading, loadError } = useNotification();
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = event => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    const escape = event => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="sf-notification-dropdown" ref={root}
      onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button type="button" ref={trigger} className="sf-icon-button" aria-expanded={open} aria-controls={panelId}
        aria-label={loaded ? `Notifications, ${unreadCount} unread` : "Notifications"}
        onClick={() => setOpen(value => !value)}>
        <FiBell aria-hidden="true" />
        {loaded && unreadCount > 0 && <span className="sf-count" aria-hidden="true">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button>
      <section className="sf-notification-panel" id={panelId} hidden={!open} aria-label="Recent notifications">
        <header><h2>Notifications</h2>{loaded && <span>{unreadCount} unread</span>}</header>
        <div className="sf-notification-panel-items" tabIndex={open && notifications.length > 0 ? 0 : undefined}
          role="group" aria-label="Latest notifications">
          {loadError && <p className="sf-notification-state" role="alert">{loaded ? "Could not refresh. Showing the last loaded notifications." : loadError}</p>}
          {!loaded && !loadError && <p className="sf-notification-state" role="status">Loading notifications…</p>}
          {loaded && notifications.length === 0 && !loadError && <p className="sf-notification-state">No notifications yet.</p>}
          {notifications.length > 0 && <NotificationFeed items={notifications.slice(0, 5)} />}
        </div>
        <Link to="/notifications" onClick={() => setOpen(false)}>View All Notifications<FiArrowRight aria-hidden="true" /></Link>
        {loaded && loading && <span className="sr-only" role="status">Refreshing notifications…</span>}
      </section>
    </div>
  );
}

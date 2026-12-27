import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, Bell } from "lucide-react";

import { useNotification } from "../../hooks";
import { adminNotificationDestination, notificationDate } from "../staff/notifications/staffNotifications.helpers";

export default function AdminNotificationBell() {
  const { notifications, unreadCount, loaded, loadError, loading, marking, markNotificationRead } = useNotification();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const id = useId();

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

  async function follow(event, item, to) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (item.isRead) return;
    event.preventDefault();
    if (loading || marking !== null) return;
    setFailed(false);
    const current = panel.current;
    try {
      if (await markNotificationRead(item.id) && current === panel.current) navigate(to);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="nx-notice" ref={root} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button className="nx-admin-icon-button" type="button" ref={trigger} aria-controls={id}
        aria-label={loaded ? `Notifications (${unreadCount} unread)` : "Notifications"} aria-expanded={open}
        onClick={() => { setFailed(false); setOpen(value => !value); }}>
        <Bell size={18} aria-hidden="true" />
        {loaded && unreadCount > 0 && <span className="nx-notice-count" aria-hidden="true">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>}
      </button>
      {open && <section id={id} ref={panel} className="nx-notice-panel" aria-label="Recent notifications">
        <header><h2>Notifications</h2>{loaded && <span>{unreadCount} unread</span>}</header>
        <div className="nx-notice-items" tabIndex={0} role="group" aria-label="Latest notifications">
          {loadError && <p role="alert">{loaded ? "Refresh failed. Showing previous alerts." : loadError}</p>}
          {failed && !loadError && <p role="alert">Could not mark as read. Please try again.</p>}
          {!loaded && !loadError && <p role="status">Loading notifications...</p>}
          {loaded && !notifications.length && <p>No notifications yet.</p>}
          <ul>
            {notifications.slice(0, 5).map(item => {
              const target = adminNotificationDestination(item);
              const time = notificationDate(item.createdAt);
              const content = <>
                <strong>{item.title}</strong>
                <span>{item.message}</span>
                <small>{time && <time dateTime={time.iso}>{time.label}</time>}
                  <span>{item.isRead ? "Read" : "Unread"}</span></small>
              </>;
              return <li key={item.id} data-unread={!item.isRead}>
                {target ? <Link to={target.to} onClick={event => void follow(event, item, target.to)}
                  aria-disabled={!item.isRead && (loading || marking !== null) || undefined}>
                  {content}<span className="sr-only">{target.label}</span>
                </Link> : <div>{content}</div>}
              </li>;
            })}
          </ul>
        </div>
        <Link to="/admin/notifications">View all notifications <ArrowRight size={15} aria-hidden="true" /></Link>
      </section>}
    </div>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router";
import { ArrowUpRight, Bell, Check, CheckCheck, CreditCard, MessageSquare, Package, RefreshCw, TriangleAlert } from "lucide-react";

import { useAuth, useNotification } from "../../hooks";
import { adminNotificationDestination, notificationDate, staffNotificationDestination } from "../../components/staff/notifications/staffNotifications.helpers";
import "./staff-notifications.css";

const filters = [["all", "All"], ["unread", "Unread"], ["read", "Read"]];
const emptyText = { all: "No notifications yet.", unread: "No unread notifications in this feed.", read: "No read notifications yet." };
const notificationIcons = {
  ORDER_CREATED: Package, ORDER_PAID: CreditCard, ORDER_CANCELLED: Package, ORDER_STATUS_UPDATED: Package,
  SUPPORT_CREATED: MessageSquare, SUPPORT_REPLIED: MessageSquare, LOW_STOCK: TriangleAlert,
};
const formatCount = new Intl.NumberFormat();

function NotificationRow({ item, busy, marking, destination, onMark, onOpen }) {
  const Icon = notificationIcons[item.type] ?? Bell;
  const unread = item.isRead === false;
  const title = item.title || "Notification";
  const date = notificationDate(item.createdAt);

  return <li className="stn-row" data-unread={unread}>
    <Icon size={18} className="stn-type" aria-hidden="true" />
    <div className="stn-copy">
      <div className="stn-title"><h2>{title}</h2>{unread && <span className="stn-dot" role="img" aria-label="Unread" />}</div>
      {item.message && <p>{item.message}</p>}
    </div>
    {date && <time dateTime={date.iso}>{date.label}</time>}
    {(destination || unread) && <div className="stn-row-actions">
      {destination && <Link to={destination.to} className="nxs-action stn-link"
        onClick={event => onOpen(event, item, destination.to)}
        aria-disabled={unread && busy ? true : undefined}>
        {destination.label}<ArrowUpRight size={15} aria-hidden="true" />
      </Link>}
      {unread && <button type="button" className="nxs-action stn-icon"
        aria-label={marking === item.id ? `Marking ${title} as read` : `Mark ${title} as read`}
        title="Mark as read" onClick={event => void onMark(item.id, event)} disabled={busy}>
        <Check size={17} aria-hidden="true" />
      </button>}
    </div>}
  </li>;
}

function StaffNotificationFeed({ admin }) {
  const { notifications, unreadCount, loaded, loading, loadError, accessDenied, marking,
    fetchNotifications, markNotificationRead, markAllNotificationsRead } = useNotification();
  const moduleStatus = useOutletContext();
  const navigate = useNavigate();
  const mounted = useRef(false);
  const submission = useRef(false);
  const activeFilter = useRef(null);
  const [filter, setFilter] = useState("all");
  const [feedback, setFeedback] = useState(null);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => { if (!admin) void fetchNotifications(); }, [admin, fetchNotifications]);

  const busy = loading || marking !== null;
  const visible = notifications.filter(item => filter === "all" || (filter === "read" ? item.isRead === true : item.isRead === false));
  const readCount = notifications.filter(item => item.isRead === true).length;
  const feedUnread = notifications.filter(item => item.isRead === false).length;
  const counts = { all: notifications.length, unread: unreadCount, read: readCount };

  function refresh() {
    if (busy || submission.current) return;
    setFeedback(null);
    void fetchNotifications({ refresh: true });
  }

  async function mark(id, event, destination) {
    if (busy || submission.current) return;
    submission.current = true;
    if (event.detail === 0 && !destination) activeFilter.current?.focus();
    setFeedback(null);
    const all = id === "all";
    try {
      const confirmed = all ? await markAllNotificationsRead() : await markNotificationRead(id);
      if (!confirmed || !mounted.current) return;
      if (destination) navigate(destination);
      else setFeedback({ text: all ? "All notifications marked as read." : "Notification marked as read." });
    } catch (error) {
      if (!mounted.current || [401, 403].includes(error?.response?.status)) return;
      setFeedback({ error: true, text: all ? "Could not mark all notifications as read." : "Could not mark this notification as read." });
    } finally {
      submission.current = false;
    }
  }

  function open(event, item, destination) {
    if (item.isRead !== false || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    void mark(item.id, event, destination);
  }

  return <div className="stn-workspace">
    <header className="stn-header">
      <div><h1>Notifications</h1><p>Review order, support and inventory updates sent to your account.</p></div>
      <div className="stn-actions">
        <button type="button" className="nxs-action" disabled={busy} onClick={refresh}>
          <RefreshCw size={16} aria-hidden="true" />{loading ? "Refreshing…" : "Refresh"}
        </button>
        <button type="button" className="nxs-action stn-primary" disabled={!loaded || !unreadCount || busy}
          onClick={event => void mark("all", event)}>
          <CheckCheck size={16} aria-hidden="true" />{marking === "all" ? "Marking all…" : "Mark all as read"}
        </button>
      </div>
    </header>
    <section className="stn-panel" aria-label="Notification feed">
      <div className="stn-filters" role="group" aria-label="Filter notifications">
        {filters.map(([value, label]) => <button key={value} className="nxs-action" type="button"
          ref={filter === value ? activeFilter : null} aria-pressed={filter === value} disabled={!loaded}
          onClick={() => { setFilter(value); setFeedback(null); }}>
          {label}{loaded && <span className="stn-count">{formatCount.format(counts[value])}</span>}
        </button>)}
      </div>

      {loadError && <div className="stn-notice stn-error">
        <p role="alert">{accessDenied ? "Access to notifications was denied."
          : loaded ? "Could not refresh notifications. Showing the last loaded feed." : "Could not load notifications."}</p>
        <button type="button" className="nxs-action" onClick={refresh} disabled={busy}>Retry</button>
      </div>}
      {feedback && !accessDenied && <p className={`stn-notice ${feedback.error ? "stn-error" : "stn-success"}`}
        role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
      {loading && <p className={loaded ? "sr-only" : "stn-state"} role="status">
        {loaded ? "Refreshing notifications…" : "Loading notifications…"}
      </p>}
      {!loaded && !loading && !loadError && <p className="stn-state" role="status">Loading notifications…</p>}
      {loaded && unreadCount !== feedUnread && <p className="stn-state stn-count-note">Refresh to reconcile the server unread count with the feed.</p>}
      {loaded && visible.length > 0 && <ul className="stn-feed" aria-label="Notifications">
        {visible.map(item => <NotificationRow key={item.id} item={item} busy={busy} marking={marking}
          destination={admin ? adminNotificationDestination(item) : staffNotificationDestination(item, moduleStatus)}
          onMark={mark} onOpen={open} />)}
      </ul>}
      {loaded && !visible.length && !loadError && <p className="stn-state">{emptyText[filter]}</p>}
    </section>
  </div>;
}

export default function StaffNotifications({ admin = false }) {
  const { user, isAuthenticated } = useAuth();
  return isAuthenticated && user ? <StaffNotificationFeed admin={admin} key={`${user.id}:${user.role}`} /> : null;
}

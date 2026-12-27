import { useRef, useState } from "react";
import { FiCheck, FiRefreshCw } from "react-icons/fi";

import AccountLayout from "../../components/account/AccountLayout";
import { NotificationFeed } from "../../components/account/NotificationFeed";
import { useNotification } from "../../hooks";

const filters = [["all", "All"], ["unread", "Unread"], ["read", "Read"]];
const emptyMessages = {
  all: "No notifications yet.",
  unread: "You’re all caught up.",
  read: "No read notifications.",
};

export default function Notifications() {
  const {
    notifications, unreadCount, loaded, loading, loadError, marking,
    fetchNotifications, markNotificationRead, markAllNotificationsRead,
  } = useNotification();
  const [filter, setFilter] = useState("all");
  const [feedback, setFeedback] = useState(null);
  const pressedFilter = useRef(null);
  const rowBusy = marking !== null || loading;
  const counts = {
    all: notifications.length,
    unread: notifications.filter(item => !item.isRead).length,
    read: notifications.filter(item => item.isRead).length,
  };

  const visible = notifications.filter(item => filter === "all" || (filter === "read" ? item.isRead : !item.isRead));
  const refresh = () => {
    setFeedback(null);
    fetchNotifications({ refresh: true });
  };

  const markItem = async (id, event) => {
    if (rowBusy) return;
    if (event.detail === 0) pressedFilter.current?.focus();
    setFeedback(null);
    try {
      if (!(await markNotificationRead(id))) return;
      setFeedback({ message: "Notification marked as read." });
    } catch (error) {
      setFeedback({ error: true, message: error.response?.data?.message || "Could not mark the notification as read." });
    }
  };

  const markAll = async event => {
    if (rowBusy || !unreadCount) return;
    if (event.detail === 0) pressedFilter.current?.focus();
    setFeedback(null);
    try {
      if (!(await markAllNotificationsRead())) return;
      setFeedback({ message: "All notifications marked as read." });
    } catch (error) {
      setFeedback({ error: true, message: error.response?.data?.message || "Could not mark all notifications as read." });
    }
  };

  return (
    <AccountLayout section="Notifications">
      <section className="sf-notifications-page" aria-labelledby="notifications-heading">
        <header className="sf-notifications-heading">
          <h2 id="notifications-heading">Notifications</h2>
          <div className="sf-notifications-actions">
            <button type="button" className="sf-notification-control" disabled={rowBusy}
              onClick={refresh} aria-label="Refresh notifications" title="Refresh notifications">
              <FiRefreshCw aria-hidden="true" />
            </button>
            <button type="button" className="sf-notification-control" disabled={!loaded || !unreadCount || rowBusy}
              onClick={markAll}>
              <FiCheck aria-hidden="true" />{marking === "all" ? "Marking…" : "Mark all as read"}
            </button>
          </div>
        </header>

        <div className="sf-notifications-filters" role="group" aria-label="Filter notifications">
          {filters.map(([value, label]) => (
            <button key={value} type="button" ref={filter === value ? pressedFilter : null}
              aria-pressed={filter === value} disabled={!loaded} onClick={() => setFilter(value)}>
              {label}{loaded && <span>{counts[value]}</span>}
            </button>
          ))}
        </div>

        {loadError && <p className="sf-notification-feedback is-error" role="alert">
          {loadError}{loaded && " Showing the last loaded notifications."}
        </p>}
        {feedback && <p className={`sf-notification-feedback${feedback.error ? " is-error" : ""}`} role={feedback.error ? "alert" : "status"}>
          {feedback.message}
        </p>}
        {loading && <p className={loaded ? "sr-only" : "sf-notification-state"} role="status">
          {loaded ? "Refreshing notifications…" : "Loading notifications…"}
        </p>}
        {loaded && visible.length > 0 && (
          <NotificationFeed items={visible} onMarkRead={markItem} marking={marking} disabled={rowBusy} />
        )}
        {loaded && !visible.length && !loadError && <p className="sf-notification-state">{emptyMessages[filter]}</p>}
      </section>
    </AccountLayout>
  );
}

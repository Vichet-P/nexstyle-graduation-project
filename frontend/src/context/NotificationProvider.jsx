import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { useMatch } from "react-router";
import { notificationApi } from "../api/notificationApi";
import { useAuth } from "../hooks/useAuth";
import { NotificationContext } from "./NotificationContext";

const emptyFeed = {
  owner: null,
  notifications: [],
  unreadCount: 0,
  loaded: false,
  loading: false,
  loadError: "",
  accessDenied: false,
  marking: null,
};

const denied = error => [401, 403].includes(error?.response?.status);
const deniedMessage = "Access to notifications was denied.";

export function NotificationProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const { id, role } = user ?? {};
  const owner = useMemo(() => isAuthenticated && id != null ? { id, role } : null, [isAuthenticated, id, role]);
  const adminWorkspace = Boolean(useMatch("/admin/*")) && owner?.role === "ADMIN";
  const [feed, setFeed] = useState(emptyFeed);
  const active = useRef(null);
  const attemptedOwner = useRef(null);
  const attemptedVisit = useRef(null);

  useLayoutEffect(() => () => {
    if (active.current?.owner === owner) active.current = null;
    if (attemptedOwner.current === owner) attemptedOwner.current = null;
    if (attemptedVisit.current?.owner === owner) attemptedVisit.current = null;
  }, [owner]);

  const updateFeed = useCallback(update => {
    setFeed(current => {
      const scoped = current.owner === owner ? current : emptyFeed;
      return { ...scoped, ...update(scoped), owner };
    });
  }, [owner]);

  const clearDeniedFeed = useCallback(() => {
    updateFeed(() => ({ ...emptyFeed, accessDenied: true, loadError: deniedMessage }));
  }, [updateFeed]);

  const fetchNotifications = useCallback(({ refresh = false, visit = null } = {}) => {
    if (owner == null) return;
    if (visit !== null) {
      if (attemptedVisit.current?.owner === owner && attemptedVisit.current.key === visit) return;
      attemptedVisit.current = { owner, key: visit };
    } else if (!refresh) {
      attemptedVisit.current = null;
    }
    if (active.current?.owner === owner) return active.current.promise;
    if (!refresh && attemptedOwner.current === owner) return;

    attemptedOwner.current = owner;
    const request = { owner };
    active.current = request;
    updateFeed(() => ({ loading: true, loadError: "", accessDenied: false }));
    request.promise = notificationApi.getMyNotifications()
      .then(data => {
        if (active.current !== request) return;
        const notifications = data?.notifications ?? data?.data;
        if (data?.success === false || !Array.isArray(notifications)) {
          throw new Error("Notification response is unavailable.");
        }
        const count = data.unreadCount;
        const unreadCount = Number.isInteger(count) && count >= 0
          ? count : notifications.filter(notification => !notification.isRead).length;
        updateFeed(() => ({ notifications, unreadCount, loaded: true, loadError: "" }));
        return { notifications, unreadCount };
      })
      .catch(error => {
        if (active.current !== request) return;
        if (denied(error)) clearDeniedFeed();
        else updateFeed(() => ({ loadError: error.response?.data?.message || "Could not load notifications." }));
      })
      .finally(() => {
        if (active.current === request) {
          active.current = null;
          updateFeed(() => ({ loading: false }));
        }
      });
    return request.promise;
  }, [owner, updateFeed, clearDeniedFeed]);

  // Use the same single-flight gate as manual refresh and read mutations.
  useEffect(() => {
    if (!adminWorkspace) return;
    let timer;
    const refresh = () => {
      if (!document.hidden) void fetchNotifications({ refresh: true });
    };
    const resume = () => {
      clearInterval(timer);
      if (document.hidden) return;
      refresh();
      timer = setInterval(refresh, 20_000);
    };
    const initial = setTimeout(resume, 0);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [adminWorkspace, fetchNotifications]);

  const markRead = useCallback((notificationId, write) => {
    if (owner == null) return;
    if (active.current?.owner === owner) {
      return active.current.action === notificationId ? active.current.promise : Promise.resolve(false);
    }
    const request = { owner, action: notificationId };
    active.current = request;
    updateFeed(() => ({ marking: notificationId }));
    request.promise = write().then(data => {
      if (active.current !== request) return false;
      if (data?.success !== true) throw new Error("The read update was not confirmed.");
      updateFeed(current => {
        const all = notificationId === "all";
        const changed = current.notifications.some(item => item.id === notificationId && !item.isRead);
        return {
          notifications: current.notifications.map(item =>
            all || item.id === notificationId ? { ...item, isRead: true } : item,
          ),
          unreadCount: all ? 0 : Math.max(current.unreadCount - Number(changed), 0),
        };
      });
      return true;
    }).catch(error => {
      if (active.current !== request) return false;
      // A previously visible row can become inaccessible after grant revocation.
      if (denied(error) || error?.response?.status === 404) clearDeniedFeed();
      throw error;
    }).finally(() => {
      if (active.current === request) {
        active.current = null;
        updateFeed(() => ({ marking: null }));
      }
    });
    return request.promise;
  }, [owner, updateFeed, clearDeniedFeed]);

  const markNotificationRead = useCallback(id =>
    markRead(id, () => notificationApi.markRead(id)), [markRead]);
  const markAllNotificationsRead = useCallback(() =>
    markRead("all", notificationApi.markAllRead), [markRead]);

  const resetNotifications = useCallback(() => {
    active.current = null;
    attemptedOwner.current = null;
    attemptedVisit.current = null;
    setFeed(emptyFeed);
  }, []);

  const current = owner != null && feed.owner === owner ? feed : emptyFeed;
  return (
    <NotificationContext.Provider value={{
      ...current,
      fetchNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      resetNotifications,
    }}>
      {children}
    </NotificationContext.Provider>
  );
}

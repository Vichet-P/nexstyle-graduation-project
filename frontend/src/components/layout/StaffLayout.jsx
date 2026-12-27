import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { Bell, ChevronDown, ChevronRight, LayoutDashboard, LogOut, Store, User } from "lucide-react";
import { useAuth, useCart, useNotification, useWishlist } from "../../hooks";
import { StaffNavigation, StaffNavToggle } from "./StaffNavigation";
import { staffNavigation, useStaffDrawer } from "./staffNavigationState";
import { useStaffModuleAccess } from "./useStaffModuleAccess";
import { StaffWorkspaceContext, createStaffWorkspaceCache } from "../staff/staffWorkspaceCache";
import { getSessionGeneration } from "../../api/axiosClient";
import "../../styles/staff-layout.css";

const sections = staffNavigation.flatMap(group => group.links);

function StaffAccount({ user, logout }) {
  const [pending, setPending] = useState(false);
  const menu = useRef(null);
  const trigger = useRef(null);
  const lock = useRef(false);
  const initials = user?.name?.trim().split(/\s+/).slice(0, 2)
    .map(part => Array.from(part)[0]).join("").toUpperCase() || "S";

  useEffect(() => {
    function dismiss(event) {
      if (menu.current && !menu.current.contains(event.target)) menu.current.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  async function signOut() {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      await logout();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  const closeMenu = () => { menu.current.open = false; };
  return <details className="nxs-account" ref={menu}
    onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeMenu();
    }}
    onKeyDown={event => {
      if (event.key !== "Escape" || !menu.current.open) return;
      event.preventDefault();
      closeMenu();
      trigger.current?.focus();
    }}>
    <summary className="nxs-account-trigger" ref={trigger} aria-label="Staff account menu">
      <span className="nxs-avatar" aria-hidden="true">{initials}</span>
      <span className="nxs-account-name">{user?.name || "Staff"}</span>
      <ChevronDown size={15} aria-hidden="true" />
    </summary>
    <div className="nxs-account-popover">
      <div className="nxs-account-info">
        <strong>{user?.name || "Staff"}</strong>
        {user?.email && <span>{user.email}</span>}
        <span>{user?.role === "ADMIN" ? "Administrator" : "Staff"}</span>
      </div>
      <Link to="/staff/profile" onClick={closeMenu}><User size={16} aria-hidden="true" />Profile</Link>
      {user?.role === "ADMIN" && <Link to="/admin" onClick={closeMenu}><LayoutDashboard size={16} aria-hidden="true" />Admin workspace</Link>}
      <button className="nxs-logout" type="button" disabled={pending} onClick={signOut}>
        <LogOut size={16} aria-hidden="true" />{pending ? "Signing out…" : "Logout"}
      </button>
    </div>
  </details>;
}

function ModuleContent({ status, retry, label, moduleStatus }) {
  if (status === "allowed") return <Outlet context={moduleStatus} />;
  if (status === "checking") return <p className="nxs-access-panel" role="status">Checking access to {label.toLowerCase()}…</p>;

  return <section className="nxs-access-panel" aria-labelledby="nxs-access-title">
    <h1 id="nxs-access-title">{status === "denied" ? "Access restricted" : "Access check unavailable"}</h1>
    <p>{status === "denied" ? `This account does not have access to ${label.toLowerCase()}.`
      : `We could not check access to ${label.toLowerCase()} right now.`}</p>
    <div className="nxs-access-actions">
      <Link to="/staff" className="nxs-action">Back to overview</Link>
      <button type="button" className="nxs-action" onClick={retry}>Recheck access</button>
    </div>
  </section>;
}

export default function StaffLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname, search, key } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { resetCart } = useCart();
  const { unreadCount, fetchNotifications, resetNotifications } = useNotification();
  const { setWishlistItems } = useWishlist();
  const access = useStaffModuleAccess(user, pathname);
  const { grantSnapshot } = access;
  const ordersAccess = access.status("orders");
  const supportAccess = access.status("support");
  const scope = JSON.stringify([user?.id, user?.role, getSessionGeneration(), grantSnapshot]);
  const workspace = useMemo(() => createStaffWorkspaceCache(scope, ordersAccess, supportAccess),
    [scope, ordersAccess, supportAccess]);
  const { dialog, closeRef, restore, mobileRef, open, show } = useStaffDrawer(key);
  const path = pathname.replace(/\/+$/, "").toLowerCase();
  const section = sections.find(item => path === item.to || (!item.end && path.startsWith(item.to + "/")));
  const detail = section?.module === "support" && path !== section.to;
  const activeTo = section?.to;
  const sectionStatus = access.status(section?.module);

  useEffect(() => {
    if (path !== "/staff/notifications") void fetchNotifications();
  }, [fetchNotifications, path]);

  useEffect(() => {
    if (user?.role === "STAFF" && grantSnapshot !== null) void fetchNotifications({ refresh: true });
  }, [fetchNotifications, grantSnapshot, user?.role]);

  const query = new URLSearchParams(search);
  query.delete("orderId");
  const ordersSearch = path === "/staff/orders" ? query.toString() : workspace.getOrdersSearch();
  useEffect(() => {
    if (path === "/staff/orders" && ordersAccess === "allowed") workspace.rememberOrdersSearch(ordersSearch);
  }, [workspace, path, ordersSearch, ordersAccess]);

  async function handleLogout() {
    await logout();
    resetCart();
    setWishlistItems([]);
    resetNotifications();
    navigate("/");
  }

  return <div className={`nx-staff${collapsed ? " is-collapsed" : ""}`}>
    <StaffNavigation ordersSearch={ordersSearch ? "?" + ordersSearch : ""} dialog={dialog} closeRef={closeRef} restore={restore} access={access} recheck={user?.role === "STAFF"} unreadCount={unreadCount} activeTo={activeTo} />

    <div className="nxs-column">
      <header className="nxs-topbar">
        <div className="nxs-topbar-start">
          <StaffNavToggle drawerOpen={open} onOpen={show} mobileRef={mobileRef}
            collapsed={collapsed} onCollapse={() => setCollapsed(value => !value)} />
          <nav className="nxs-breadcrumbs" aria-label="Staff breadcrumb">
            <span className="nxs-crumb-root">Staff</span>
            <ChevronRight className="nxs-crumb-root" size={14} aria-hidden="true" />
            {detail && sectionStatus === "allowed" ? <>
              <Link to={section.to}>{section.label}</Link><ChevronRight size={14} aria-hidden="true" />
              <span className="nxs-crumb-detail" aria-current="page">Ticket</span>
            </> : <span aria-current="page">{section?.label || "Workspace"}</span>}
          </nav>
        </div>
        <div className="nxs-topbar-actions">
          <Link to="/" className="nxs-action nxs-store" aria-label="View Store" title="View Store">
            <Store size={17} aria-hidden="true" /><span>View Store</span>
          </Link>
          <Link to="/staff/notifications" className="nxs-icon nxs-alerts"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"} title="Notifications">
            <Bell size={19} aria-hidden="true" />
            {unreadCount > 0 && <span aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</span>}
          </Link>
          <StaffAccount key={key} user={user} logout={handleLogout} />
        </div>
      </header>
      <main className="staff-workspace nxs-main">
        <StaffWorkspaceContext.Provider value={workspace}>
          <ModuleContent status={sectionStatus} retry={access.retry} label={section?.label} moduleStatus={access.status} />
        </StaffWorkspaceContext.Provider>
      </main>
    </div>
  </div>;
}

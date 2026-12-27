import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import {
  Archive, BarChart3, Bell, Box, CalendarDays, Camera, ChevronDown, ChevronRight, Gift,
  House, Image, KeyRound, LogOut, Menu, MessageSquare, PanelLeftClose, PanelLeftOpen, Settings,
  ShoppingBag, Store, Tag, TicketPercent, User, Users, X,
} from "lucide-react";

import { useAuth, useCart, useNotification, useWishlist } from "../../hooks";
import AdminNotificationBell from "../admin/AdminNotificationBell";
import "../../styles/admin.css";

const groups = [
  { label: "Overview", links: [
    { to: "/admin", label: "Dashboard", icon: House, end: true },
    { to: "/admin/notifications", label: "Notifications", icon: Bell, alerts: true },
  ] },
  { label: "Commerce", links: [
    { to: "/admin/orders", label: "Orders", icon: ShoppingBag },
    { to: "/admin/products", label: "Products", icon: Box },
    { to: "/admin/categories", label: "Categories", icon: Tag },
    { to: "/admin/inventory", label: "Inventory", icon: Archive },
  ] },
  { label: "Customers & offers", links: [
    { to: "/admin/customers", label: "Customers", icon: User },
    { to: "/admin/support", label: "Support", icon: MessageSquare },
    { to: "/admin/promos", label: "Promotions", icon: TicketPercent },
    { to: "/admin/rewards", label: "Rewards", icon: Gift },
  ] },
  { label: "Intelligence", links: [
    { to: "/admin/reports", label: "Reports", icon: BarChart3 },
    { to: "/admin/visual-search", label: "Visual Search", icon: Camera },
  ] },
  { label: "System", links: [
    { to: "/admin/homepage", label: "Homepage", icon: Image },
    { to: "/admin/staff", label: "Staff", icon: Users },
    { to: "/admin/permissions", label: "Permissions", icon: KeyRound },
    { to: "/admin/schedules", label: "Schedule", icon: CalendarDays },
    { to: "/admin/settings", label: "Settings", icon: Settings },
  ] },
];

const navigation = groups.flatMap(group => group.links);
const desktopQuery = "(min-width: 1024px)";
const accountLinks = [
  { to: "/admin", label: "Dashboard overview", icon: BarChart3 },
  { to: "/admin/promos", label: "Promotions", icon: TicketPercent },
  { to: "/admin/permissions", label: "Permissions", icon: KeyRound },
  { to: "/staff", label: "Staff panel", icon: Users },
];

function AdminNavigation({ onNavigate }) {
  const { unreadCount } = useNotification();
  return (
    <nav aria-label="Admin navigation" className="nx-admin-nav">
      {groups.map(({ label, links }) => (
        <section className="nx-admin-nav-group" key={label} aria-label={label}>
          <h2>{label}</h2>
          {links.map(({ to, label: name, icon: Icon, end, alerts }) => {
            const count = alerts && unreadCount > 0;
            const title = count ? `${name} (${unreadCount} unread)` : name;
            return (
            <NavLink key={to} to={to} end={end} className="nx-admin-nav-link"
              onClick={onNavigate} aria-label={title} title={title}>
              <Icon size={18} aria-hidden="true" />
              <span>{name}</span>
              {count && <span className="nx-notice-count" aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</span>}
            </NavLink>
            );
          })}
        </section>
      ))}
    </nav>
  );
}

function SidebarBrand({ onNavigate }) {
  return (
    <Link to="/admin" className="nx-admin-brand" aria-label="NexStyle dashboard" onClick={onNavigate}>
      <span aria-hidden="true" className="nx-admin-brand-mark">N</span>
      <span className="nx-admin-brand-copy"><strong>NexStyle</strong><small>Admin workspace</small></span>
    </Link>
  );
}

function AdminAccount({ user, onLogout }) {
  const menu = useRef(null);
  const trigger = useRef(null);
  const lock = useRef(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const dismiss = event => {
      if (!menu.current?.contains(event.target) && menu.current) menu.current.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  async function signOut() {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      await onLogout();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  const initials = user?.name?.trim().split(/\s+/).slice(0, 2)
    .map(part => part.charAt(0)).join("").toUpperCase() || "A";

  return (
    <details className="nx-admin-account" ref={menu}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={event => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.preventDefault();
          event.currentTarget.open = false;
          trigger.current?.focus();
        }
      }}>
      <summary ref={trigger} className="nx-admin-account-trigger" aria-label="Admin account menu">
        <span className="nx-admin-avatar" aria-hidden="true">{initials}</span>
        <span className="nx-admin-account-trigger-name">{user?.name || "Admin"}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </summary>
      <div className="nx-admin-account-panel">
        <div className="nx-admin-account-info">
          <strong>{user?.name || "Admin"}</strong>
          {user?.email && <span>{user.email}</span>}
          <span>{user?.role === "ADMIN" ? "Administrator" : user?.role}</span>
        </div>
        {accountLinks.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} onClick={() => { menu.current.open = false; }}>
            <Icon size={16} aria-hidden="true" />{label}
          </Link>
        ))}
        <button type="button" className="nx-admin-signout" onClick={signOut} disabled={pending}>
          <LogOut size={16} aria-hidden="true" />{pending ? "Signing out…" : "Logout"}
        </button>
      </div>
    </details>
  );
}

export default function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawer = useRef(null);
  const drawerTrigger = useRef(null);
  const closeButton = useRef(null);
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { resetCart } = useCart();
  const { resetNotifications } = useNotification();
  const { setWishlistItems } = useWishlist();

  const path = pathname.replace(/\/+$/, "").toLowerCase();
  const section = navigation.find(item => path === item.to || (!item.end && path.startsWith(item.to + "/")));
  const subpage = path === "/admin/products/create" ? "New product" :
    path.startsWith("/admin/products/edit/") ? "Edit product" : "";

  useEffect(() => { drawer.current?.close(); }, [key]);

  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const media = window.matchMedia(desktopQuery);
    const closeOnDesktop = () => { if (media.matches) drawer.current?.close(); };
    media.addEventListener("change", closeOnDesktop);
    closeOnDesktop();
    return () => {
      document.body.style.overflow = previousOverflow;
      media.removeEventListener("change", closeOnDesktop);
    };
  }, [drawerOpen]);

  function openDrawer() {
    const panel = drawer.current;
    if (!panel || panel.open || window.matchMedia(desktopQuery).matches) return;
    panel.showModal();
    setDrawerOpen(true);
    closeButton.current?.focus();
  }

  function closeDrawer() {
    setDrawerOpen(false);
    if (!window.matchMedia(desktopQuery).matches) drawerTrigger.current?.focus();
  }

  function wrapDrawerFocus(event) {
    if (event.key !== "Tab") return;
    const controls = event.currentTarget.querySelectorAll("a[href], button:not([disabled])");
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  async function handleLogout() {
    await logout();
    resetCart();
    setWishlistItems([]);
    resetNotifications();
    navigate("/");
  }

  return (
    <div className={`nx-admin${collapsed ? " is-collapsed" : ""}`}>
      <aside className="nx-admin-sidebar">
        <div className="nx-admin-sidebar-top"><SidebarBrand /></div>
        <AdminNavigation />
      </aside>

      <dialog id="nx-admin-drawer" ref={drawer} className="nx-admin-drawer" aria-label="Admin navigation menu"
        onClose={closeDrawer} onKeyDown={wrapDrawerFocus}
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="nx-admin-drawer-content">
          <div className="nx-admin-sidebar-top">
            <SidebarBrand onNavigate={() => drawer.current?.close()} />
            <button className="nx-admin-icon-button" type="button" ref={closeButton} aria-label="Close navigation"
              onClick={() => drawer.current?.close()}><X size={19} aria-hidden="true" /></button>
          </div>
          <AdminNavigation onNavigate={() => drawer.current?.close()} />
        </div>
      </dialog>

      <div className="nx-admin-column">
        <header className="nx-admin-topbar">
          <div className="nx-admin-topbar-start">
            <button className="nx-admin-icon-button nx-admin-mobile-toggle" type="button" ref={drawerTrigger}
              aria-expanded={drawerOpen} aria-controls="nx-admin-drawer" onClick={openDrawer} aria-label="Open navigation">
              <Menu size={19} aria-hidden="true" />
            </button>
            <button type="button" className="nx-admin-icon-button nx-admin-desktop-toggle" onClick={() => setCollapsed(value => !value)}
              aria-expanded={!collapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
              {collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
            </button>
            <nav className="nx-admin-crumbs" aria-label="Admin breadcrumb">
              <span className="nx-admin-crumb-root">Admin</span>
              <ChevronRight size={14} aria-hidden="true" className="nx-admin-crumb-root" />
              {subpage ? <>
                <Link to={section.to}>{section.label}</Link><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{subpage}</span>
              </> : <span aria-current="page">{section?.label || "Workspace"}</span>}
            </nav>
          </div>
          <div className="nx-admin-topbar-actions">
            <Link to="/" className="nx-admin-button nx-admin-store" aria-label="View Store" title="View Store">
              <Store size={17} aria-hidden="true" /><span>View Store</span>
            </Link>
            <AdminNotificationBell key={key + ":" + user?.id} />
            <AdminAccount key={key} user={user} onLogout={handleLogout} />
          </div>
        </header>
        <main className="admin-workspace nx-admin-main"><Outlet /></main>
      </div>
    </div>
  );
}

import { Link, NavLink } from "react-router";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { staffNavigation } from "./staffNavigationState";

export function StaffNavToggle({ drawerOpen, onOpen, mobileRef, collapsed, onCollapse }) {
  return <>
    <button type="button" className="nxs-icon nxs-mobile-toggle" aria-label="Open staff navigation" ref={mobileRef}
      aria-controls="nxs-drawer" aria-expanded={drawerOpen} onClick={onOpen}><Menu size={19} aria-hidden="true" /></button>
    <button type="button" className="nxs-icon nxs-desktop-toggle" onClick={onCollapse}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}
      aria-controls="nxs-sidebar">
      {collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
    </button>
  </>;
}

function Brand({ onNavigate }) {
  return <Link to="/staff" className="nxs-brand" aria-label="NexStyle staff overview" title="NexStyle Staff workspace" onClick={onNavigate}>
    <span className="nxs-brand-mark" aria-hidden="true">N</span>
    <span className="nxs-brand-copy"><strong>NexStyle</strong><small>Staff workspace</small></span>
  </Link>;
}

function MenuLinks({ access, unreadCount, onNavigate, activeTo, recheck, ordersSearch }) {
  return <nav className="nxs-nav" aria-label="Staff navigation">
    {staffNavigation.map(({ group, links }) => {
      const visible = links.filter(link => access.status(link.module) === "allowed");
      if (!visible.length) return null;
      return <section key={group} className="nxs-nav-group" aria-label={group}>
        <h2>{group}</h2>
        {visible.map(({ to, label, icon: Icon, end, alerts }) => {
          const countLabel = alerts && unreadCount > 0 ? ` (${unreadCount} unread)` : "";
          return <NavLink to={to === "/staff/orders" ? to + ordersSearch : to} end={end} key={to} className="nxs-nav-link" aria-label={label + countLabel}
            aria-current={activeTo === to ? "page" : undefined} title={label + countLabel} onClick={onNavigate}>
            <Icon size={18} aria-hidden="true" />
            <span className="nxs-nav-text">{label}</span>
            {countLabel && <span className="nxs-nav-count" aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</span>}
          </NavLink>;
        })}
      </section>;
    })}
    {recheck && <button type="button" className="nxs-retry" onClick={access.retry} title="Recheck workspace access"
      aria-label="Recheck workspace access">
      <span aria-hidden="true">↻</span><span className="nxs-nav-text">Recheck workspace access</span>
    </button>}
  </nav>;
}

function containFocus(event) {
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

export function StaffNavigation({ dialog, closeRef, restore, ...links }) {
  const close = () => dialog.current?.close();

  return <>
    <aside id="nxs-sidebar" className="nxs-sidebar">
      <div className="nxs-sidebar-head"><Brand /></div>
      <MenuLinks {...links} />
    </aside>
    <dialog id="nxs-drawer" className="nxs-drawer" ref={dialog} aria-label="Staff navigation menu"
      onClose={restore} onKeyDown={containFocus} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="nxs-drawer-content">
        <div className="nxs-sidebar-head">
          <Brand onNavigate={close} />
          <button className="nxs-icon" type="button" aria-label="Close staff navigation" ref={closeRef}
            onClick={close}><X size={19} aria-hidden="true" /></button>
        </div>
        <MenuLinks {...links} onNavigate={close} />
      </div>
    </dialog>
  </>;
}

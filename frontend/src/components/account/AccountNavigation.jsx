import { useId, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { FiChevronDown, FiLogOut } from "react-icons/fi";
import { useAuth, useCart, useNotification, useWishlist } from "../../hooks";

const sections = [
  ["My Profile", "/profile"],
  ["My Orders", "/my-orders"],
  ["Wishlist", "/wishlist"],
  ["Rewards", "/rewards"],
  ["Notifications", "/notifications"],
  ["Customer Support", "/support"],
];

export default function AccountNavigation() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { resetCart } = useCart();
  const { setWishlistItems } = useWishlist();
  const { resetNotifications } = useNotification();
  const [expanded, setExpanded] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const busy = useRef(false);
  const toggle = useRef(null);
  const panelId = useId();
  const orderDetail = /^\/orders\/[^/]+\/?$/i.test(pathname);
  const current = orderDetail ? "My Orders" : sections.find(([, path]) => pathname === path)?.[0] || "Account menu";

  const signOut = async () => {
    if (busy.current) return;
    busy.current = true;
    setSigningOut(true);
    await logout();
    resetCart();
    setWishlistItems([]);
    resetNotifications();
    navigate("/login", { replace: true });
  };

  return (
    <aside className="sf-account-sidebar" onKeyDown={event => {
      if (event.key === "Escape" && expanded) {
        setExpanded(false);
        toggle.current?.focus();
      }
    }}>
      <button ref={toggle} type="button" className="sf-account-nav-toggle"
        aria-expanded={expanded} aria-controls={panelId}
        aria-label={`Account navigation: ${current}`} onClick={() => setExpanded(value => !value)}>
        <span><small>Account menu</small>{current}</span>
        <FiChevronDown aria-hidden="true" />
      </button>
      <nav id={panelId} aria-label="Account navigation" className={`sf-account-nav${expanded ? " is-open" : ""}`}>
        <p className="sf-account-nav-caption">Your NexStyle</p>
        {sections.map(([label, to]) => orderDetail && to === "/my-orders" ? (
          <Link key={to} to={to} aria-current="location" className="is-active" onClick={() => setExpanded(false)}>{label}</Link>
        ) : (
          <NavLink key={to} to={to} end onClick={() => setExpanded(false)}
            className={({ isActive }) => isActive ? "is-active" : undefined}>{label}</NavLink>
        ))}
        <button type="button" className="sf-account-signout" onClick={signOut} disabled={signingOut}>
          <FiLogOut aria-hidden="true" />{signingOut ? "Signing out…" : "Sign out"}
        </button>
      </nav>
    </aside>
  );
}

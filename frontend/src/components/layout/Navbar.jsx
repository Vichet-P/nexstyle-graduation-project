import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  FiArrowRight,
  FiCamera,
  FiChevronDown,
  FiHeart,
  FiLogOut,
  FiMenu,
  FiSearch,
  FiShoppingBag,
  FiUser,
  FiX,
} from "react-icons/fi";

import { cartApi } from "../../api/cartApi";
import { NotificationDropdown } from "../account/NotificationFeed";
import { wishlistApi } from "../../api/wishlistApi";
import { useAuth, useCart, useNotification, useWishlist } from "../../hooks";
import { categoryProductsPath } from "../../utils/categoryNavigation";

const emptyCart = {
  items: [],
  subtotal: 0,
  totalItems: 0,
};

const leadingLinks = [["All products", "/products"], ["New arrivals", "/new-arrivals"]];
const trailingLinks = [["Women", "/women"], ["Men", "/men"], ["Sale", "/sale"]];

// Categories and collections can share names without sharing their filtering semantics.
const navigationLabelKey = label => String(label).trim().replace(/\s+/g, " ").toLowerCase();
const reserved = new Set([...leadingLinks, ...trailingLinks, ["Kids"], ["Accessories"], ["Image search"]]
  .map(([label]) => navigationLabelKey(label)));

function buildCategoryLinks(categories) {
  const categoryLinks = new Map();
  const nameCounts = new Map();
  for (const category of categories) {
    const to = categoryProductsPath(category.id);
    if (categoryLinks.has(to)) continue;
    const label = category.name.trim();
    const key = navigationLabelKey(label);
    categoryLinks.set(to, label);
    nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
  }
  const used = new Set(reserved);
  return Array.from(categoryLinks, ([to, label]) => {
    const key = navigationLabelKey(label);
    const base = reserved.has(key) || nameCounts.get(key) > 1 ? `${label} (category)` : label;
    let display = base, occurrence = 2;
    while (used.has(navigationLabelKey(display))) display = `${base} ${occurrence++}`;
    used.add(navigationLabelKey(display));
    return [display, to];
  });
}

function CategoryNavigation({ links, loading, failed, navigationProps, mobile = false, onSelect, locationKey }) {
  const disclosure = useRef(null);
  const trigger = useRef(null);
  const active = links.some(([, to]) => navigationProps(to)["aria-current"]);

  useEffect(() => {
    disclosure.current.open = false;
  }, [locationKey]);

  useEffect(() => {
    if (mobile) return;
    const closeOutside = event => {
      const menu = disclosure.current;
      if (menu?.open && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [mobile]);

  const close = (restoreFocus = false) => {
    disclosure.current.open = false;
    if (restoreFocus) trigger.current.focus({ preventScroll: true });
  };

  return <details ref={disclosure} className="sf-category-navigation"
    onBlur={mobile ? undefined : event => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
    }}
    onKeyDown={event => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }}>
    <summary ref={trigger} className={"sf-nav-link" + (active ? " is-active" : "")}>
      Categories<FiChevronDown aria-hidden="true" />
    </summary>
    <div className="sf-category-navigation-panel">
      {links.length ? <ul>
        {links.map(([label, to]) => <li key={to}>
          <Link to={to} {...navigationProps(to)} onClick={() => { close(!mobile); onSelect?.(); }}>
            {label}
          </Link>
        </li>)}
      </ul> : <p role="status">{loading ? "Loading categories…" : failed ? "Categories are temporarily unavailable." : "No categories yet."}</p>}
    </div>
  </details>;
}

export default function Navbar({ announcement, categories = [], categoriesLoading, categoriesFailed }) {
  const navigate = useNavigate();
  const { pathname, key: locationKey } = useLocation();
  const [searchParams] = useSearchParams();

  const currentSearch = searchParams.get("search") || "";

  const [visible, setVisible] = useState(false);
  const menu = useRef(null);
  const menuToggle = useRef(null);
  const accountMenu = useRef(null);
  const [desktopSearch, setDesktopSearch] = useState(currentSearch);
  const [mobileSearch, setMobileSearch] = useState(currentSearch);

  const { user, isAuthenticated, logout } = useAuth();
  const { cart, setCart, resetCart } = useCart();
  const { wishlistCount, setWishlistItems } = useWishlist();
  const {
    fetchNotifications,
    resetNotifications,
  } = useNotification();

  const cartCount = isAuthenticated ? Number(cart?.totalItems || 0) : 0;
  const isAdminUser = user?.role === "ADMIN";
  const isStaffUser = user?.role === "STAFF" || user?.role === "ADMIN";

  useEffect(() => {
    Promise.resolve().then(() => {
      setDesktopSearch(currentSearch);
      setMobileSearch(currentSearch);
    });
  }, [currentSearch]);

  useEffect(() => {
    let ignore = false;

    if (isAuthenticated) {
      Promise.allSettled([
        cartApi.getCart(),
        wishlistApi.getWishlist(),
      ]).then(([cartResult, wishlistResult]) => {
        if (ignore) return;
        if (cartResult.status === "fulfilled") setCart(cartResult.value.cart || emptyCart);
        if (wishlistResult.status === "fulfilled") setWishlistItems(wishlistResult.value.wishlist || []);
      });
    } else {
      resetCart();
      setWishlistItems([]);
      resetNotifications();
    }

    return () => { ignore = true; };
  }, [
    isAuthenticated, setCart, resetCart, setWishlistItems, resetNotifications,
  ]);

  const notificationsVisit = pathname === "/notifications" ? locationKey : null;
  useEffect(() => {
    if (isAuthenticated) fetchNotifications({ refresh: notificationsVisit !== null, visit: notificationsVisit });
  }, [isAuthenticated, notificationsVisit, fetchNotifications]);

  useEffect(() => {
    if (!visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = requestAnimationFrame(() => menu.current?.querySelector("button")?.focus({ preventScroll: true }));
    const onKey = (event) => {
      if (event.key === "Escape") setVisible(false);
      if (event.key !== "Tab") return;
      const controls = [...(menu.current?.querySelectorAll("a[href], button, input, summary") || [])]
        .filter(control => control.getClientRects().length);
      if (!controls.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    const desktop = window.matchMedia("(min-width: 1280px)");
    const closeOnDesktop = () => { if (desktop.matches) setVisible(false); };
    document.addEventListener("keydown", onKey);
    desktop.addEventListener("change", closeOnDesktop);
    const toggle = menuToggle.current;
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", closeOnDesktop);
      toggle?.focus();
    };
  }, [visible]);

  const closeMenu = () => setVisible(false);

  const getSearchUrl = (value) => {
    const keyword = value.trim();
    if (!keyword) return "/products";
    return `/products?search=${encodeURIComponent(keyword)}`;
  };

  const handleDesktopSearchSubmit = (event) => {
    event.preventDefault();
    navigate(getSearchUrl(desktopSearch));
  };

  const handleMobileSearchSubmit = (event) => {
    event.preventDefault();
    navigate(getSearchUrl(mobileSearch));
    closeMenu();
  };

  const handleLogout = () => {
    logout();
    resetCart();
    setWishlistItems([]);
    resetNotifications();
    closeMenu();
  };

  const accountLinks = isStaffUser
    ? [...(isAdminUser ? [["Admin dashboard", "/admin"]] : []), ["Staff panel", "/staff"], ["Browse store", "/products"]]
    : [["My profile", "/profile"], ["Orders", "/my-orders"], ["Rewards", "/rewards"], ["Support", "/support"], ["Notifications", "/notifications"]];
  const categoryLinks = buildCategoryLinks(categories);
  const accountAction = () => { if (accountMenu.current) accountMenu.current.open = false; };
  const navigationProps = (to) => {
    const [targetPath, query = ""] = to.split("?");
    const targetCategory = new URLSearchParams(query).get("category") || "";
    // Category links share /products; unrelated search, sort and page parameters do not change their identity.
    const isActive = pathname.replace(/\/+$/, "") === targetPath
      && (targetPath !== "/products" || (searchParams.get("category") || "") === targetCategory);
    return { className: "sf-nav-link" + (isActive ? " is-active" : ""), "aria-current": isActive ? "page" : undefined };
  };

  const categoryNavigation = { links: categoryLinks, loading: categoriesLoading, failed: categoriesFailed, navigationProps, locationKey };
  const renderNavLink = ([label, to], mobile = false) => (
    <Link key={to} to={to} {...navigationProps(to)} onClick={mobile ? closeMenu : undefined}>
      {label}{mobile && <FiArrowRight aria-hidden="true" />}
    </Link>
  );

  return (
    <>
      <header className="sf-header">
        {announcement?.title && <div className="sf-announcement">
          {announcement.ctaLink
            ? <Link to={announcement.ctaLink}>{announcement.title}{announcement.ctaLabel && <span>{announcement.ctaLabel}<FiArrowRight aria-hidden="true" /></span>}</Link>
            : <p>{announcement.title}</p>}
        </div>}
        <div className="sf-container">
          <div className="sf-masthead">
            <button type="button" ref={menuToggle} onClick={() => setVisible(true)} aria-expanded={visible}
              aria-controls="mobile-navigation" aria-label="Open menu" className="sf-icon-button sf-menu-toggle"><FiMenu aria-hidden="true" /></button>
            <Link to="/" className="sf-wordmark" aria-label="NexStyle home" onClick={closeMenu}>NexStyle</Link>
            <form role="search" aria-label="Product search" onSubmit={handleDesktopSearchSubmit} className="sf-search sf-search--desktop">
              <button type="submit" aria-label="Submit product search"><FiSearch aria-hidden="true" /></button>
              <input type="search" aria-label="Search products" value={desktopSearch}
                onChange={event => setDesktopSearch(event.target.value)} placeholder="Search the collection" />
              <Link to="/visual-search" aria-label="Search by image" title="AI visual search" className="sf-search-camera"><FiCamera aria-hidden="true" /><span>Image search</span></Link>
            </form>
            <div className="sf-header-actions">
              {isAuthenticated ? <details ref={accountMenu} className={"sf-account" + (!isStaffUser ? " sf-account--customer" : "")}
                onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) accountAction(); }}
                onKeyDown={event => { if (event.key === "Escape") { accountAction(); accountMenu.current?.querySelector("summary")?.focus(); } }}>
                <summary className="sf-icon-button" aria-label="Account menu"><FiUser aria-hidden="true" /></summary>
                <div className="sf-account-panel">
                  <p className="sf-eyebrow">Your account</p><p className="sf-account-name">{user?.name || "Account"}</p>
                  {accountLinks.map(([label, to]) => <Link key={to} to={to} onClick={accountAction}>{label}</Link>)}
                  <button type="button" onClick={() => { accountAction(); handleLogout(); }}><FiLogOut aria-hidden="true" />Log out</button>
                </div>
              </details> : <Link to="/login" className="sf-icon-button" aria-label="Sign in"><FiUser aria-hidden="true" /></Link>}
              {isAuthenticated && !isStaffUser && <div className="sf-notification-desktop"><NotificationDropdown key={locationKey} /></div>}
              {!isStaffUser && <>
                <Link to={isAuthenticated ? "/wishlist" : "/login"} className="sf-icon-button" aria-label="Wishlist">
                  <FiHeart aria-hidden="true" />{isAuthenticated && wishlistCount > 0 && <span className="sf-count">{wishlistCount}</span>}
                </Link>
                <Link to={isAuthenticated ? "/cart" : "/login"} className="sf-icon-button" aria-label={"Shopping bag, " + cartCount + " items"}>
                  <FiShoppingBag aria-hidden="true" />{cartCount > 0 && <span className="sf-count">{cartCount}</span>}
                </Link>
              </>}
            </div>
          </div>
          <nav aria-label="Main navigation" className="sf-desktop-navigation">
            {leadingLinks.map(link => renderNavLink(link))}
            <CategoryNavigation {...categoryNavigation} />
            {trailingLinks.map(link => renderNavLink(link))}
          </nav>
          <div className="sf-mobile-search-row">
            <form role="search" aria-label="Product search" className="sf-search" onSubmit={handleMobileSearchSubmit}>
              <button type="submit" aria-label="Submit product search"><FiSearch aria-hidden="true" /></button>
              <input type="search" aria-label="Search products" value={mobileSearch}
                onChange={event => setMobileSearch(event.target.value)} placeholder="Search the collection" />
            </form>
            <Link to="/visual-search" aria-label="Search by image" className="sf-mobile-camera"><FiCamera aria-hidden="true" /><span>Image search</span></Link>
            {isAuthenticated && !isStaffUser && <div className="sf-notification-mobile"><NotificationDropdown key={locationKey} /></div>}
          </div>
        </div>
      </header>

      {visible && <div className="sf-menu-overlay">
        <div className="sf-menu-backdrop" onClick={closeMenu} aria-hidden="true" />
        <div ref={menu} id="mobile-navigation" role="dialog" aria-modal="true" aria-label="Store navigation" className="sf-drawer">
          <div className="sf-drawer-heading">
            <span className="sf-wordmark">NexStyle</span>
            <button type="button" onClick={closeMenu} aria-label="Close menu" className="sf-icon-button"><FiX aria-hidden="true" /></button>
          </div>
          <div className="sf-drawer-body">
            <form role="search" aria-label="Menu product search" onSubmit={handleMobileSearchSubmit} className="sf-search">
              <button type="submit" aria-label="Submit menu search"><FiSearch aria-hidden="true" /></button>
              <input type="search" aria-label="Search products in menu" value={mobileSearch}
                onChange={event => setMobileSearch(event.target.value)} placeholder="Search the collection" />
            </form>
            <nav aria-label="Mobile navigation" className="sf-drawer-navigation">
              {leadingLinks.map(link => renderNavLink(link, true))}
              <CategoryNavigation {...categoryNavigation} mobile onSelect={closeMenu} />
              {trailingLinks.map(link => renderNavLink(link, true))}
              <Link to="/kids" {...navigationProps("/kids")} onClick={closeMenu}>Kids<FiArrowRight aria-hidden="true" /></Link>
              <Link to="/accessories" {...navigationProps("/accessories")} onClick={closeMenu}>Accessories<FiArrowRight aria-hidden="true" /></Link>
              <Link to="/visual-search" onClick={closeMenu}><span><FiCamera aria-hidden="true" />Image search</span><FiArrowRight aria-hidden="true" /></Link>
            </nav>
            <div className="sf-drawer-account">
              <p className="sf-eyebrow">Your account</p>
              {isAuthenticated ? <>
                {accountLinks.map(([label, to]) => <Link key={to} to={to} onClick={closeMenu}>{label}</Link>)}
                {!isStaffUser && <Link to="/wishlist" onClick={closeMenu}>Wishlist</Link>}
                <button type="button" onClick={handleLogout}><FiLogOut aria-hidden="true" />Log out</button>
              </> : <>
                <Link to="/login" onClick={closeMenu} className="sf-button">Sign in</Link>
                <Link to="/register" onClick={closeMenu} className="sf-button sf-button--secondary">Create an account</Link>
              </>}
            </div>
          </div>
        </div>
      </div>}
    </>
  );
}

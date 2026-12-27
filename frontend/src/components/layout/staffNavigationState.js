import { useEffect, useRef, useState } from "react";
import { BarChart3, Bell, Box, CalendarDays, ClipboardList, Headphones, Home, Package, Tag, User } from "lucide-react";

const desktopQuery = "(min-width: 1024px)";

export const staffNavigation = [
  { group: "Overview", links: [
    { to: "/staff", label: "Overview", icon: Home, end: true },
  ] },
  { group: "Commerce", links: [
    { to: "/staff/orders", label: "Orders", icon: ClipboardList, module: "orders" },
    { to: "/staff/products", label: "Products", icon: Package, module: "products" },
    { to: "/staff/promos", label: "Promotions", icon: Tag, module: "promos" },
    { to: "/staff/inventory", label: "Inventory", icon: Box, module: "inventory" },
  ] },
  { group: "Customer care", links: [
    { to: "/staff/support", label: "Support", icon: Headphones, module: "support" },
  ] },
  { group: "Workspace", links: [
    { to: "/staff/reports", label: "Reports", icon: BarChart3, module: "reports" },
    { to: "/staff/schedule", label: "Schedule", icon: CalendarDays },
    { to: "/staff/notifications", label: "Notifications", icon: Bell, alerts: true },
    { to: "/staff/profile", label: "Profile", icon: User },
  ] },
];

export function useStaffDrawer(locationKey) {
  const dialog = useRef(null);
  const mobileRef = useRef(null);
  const closeRef = useRef(null);
  const [open, setOpen] = useState(false);

  useEffect(() => { dialog.current?.close(); }, [locationKey]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const media = window.matchMedia(desktopQuery);
    const closeOnDesktop = () => { if (media.matches) dialog.current?.close(); };
    media.addEventListener("change", closeOnDesktop);
    closeOnDesktop();
    return () => {
      document.body.style.overflow = previous;
      media.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  return {
    dialog,
    mobileRef,
    closeRef,
    open,
    show() {
      if (!dialog.current || dialog.current.open || window.matchMedia(desktopQuery).matches) return;
      dialog.current.showModal();
      setOpen(true);
      closeRef.current?.focus();
    },
    restore() {
      setOpen(false);
      if (!window.matchMedia(desktopQuery).matches) mobileRef.current?.focus();
    },
  };
}

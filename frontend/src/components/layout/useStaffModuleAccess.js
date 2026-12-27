import { useEffect, useState } from "react";
import axiosClient from "../../api/axiosClient";

const modules = {
  orders: ["MANAGE_ORDERS"],
  inventoryWrite: ["MANAGE_INVENTORY"],
  inventory: ["VIEW_INVENTORY", "MANAGE_INVENTORY"],
  support: ["MANAGE_SUPPORT"],
  products: ["MANAGE_PRODUCTS"],
  promos: ["MANAGE_PROMOTIONS"],
  reports: ["VIEW_REPORTS"],
};

export function useStaffModuleAccess(user, pathname) {
  const { id, role } = user ?? {};
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (role !== "STAFF" || id == null) return;
    const controller = new AbortController();
    const { signal } = controller;
    let pending = false;
    async function check() {
      if (signal.aborted || pending || document.hidden) return;
      pending = true;
      try {
        const { data } = await axiosClient.get("/staff/access", { signal, timeout: 10000 });
        if (!Array.isArray(data?.permissions)) throw new Error("Invalid access response");
        if (!signal.aborted) setResult({ id, permissions: [...new Set(data.permissions)].sort() });
      } catch (error) {
        if (!signal.aborted) setResult({ id, failed: true, denied: error.response?.status === 403 });
      } finally {
        pending = false;
      }
    }
    void check();
    const timer = window.setInterval(check, 20_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [id, role, attempt, pathname]);

  const current = result?.id === id ? result : null;
  function status(key) {
    if (!key || role === "ADMIN") return "allowed";
    if (role !== "STAFF" || id == null) return "unavailable";
    if (!current) return "checking";
    if (current.failed) return current.denied ? "denied" : "unavailable";
    return modules[key]?.some(grant => current.permissions.includes(grant)) ? "allowed" : "denied";
  }
  return { status, retry: () => setAttempt(value => value + 1),
    grantSnapshot: current?.permissions?.join(",") ?? null };
}

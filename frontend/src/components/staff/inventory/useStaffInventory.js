import { useCallback, useEffect, useRef, useState } from "react";
import { authApi } from "../../../api/authApi";
import { productApi } from "../../../api/productApi";
import { productSizeApi } from "../../../api/productSizeApi";

const forbidden = error => [401, 403].includes(error?.response?.status);

export function useStaffInventory(userId, role) {
  const session = useRef(null);
  const [view, setView] = useState({ state: "loading", rows: null, catalog: null, canEdit: false });
  const [pending, setPending] = useState("refresh");
  const [outcome, setOutcome] = useState(null);

  const load = useCallback(async (current, { afterRejection = false } = {}) => {
    const [inventory, products, actor] = await Promise.allSettled([
      productSizeApi.getInventory(),
      productApi.getInventoryCatalog({ limit: 100, includeInactive: true }),
      role === "ADMIN" ? authApi.me() : null,
    ]);
    if (!current.active) return false;
    const invalidActor = role === "ADMIN" && (forbidden(actor.reason)
      || (actor.status === "fulfilled" && actor.value?.user?.id !== userId));
    const denied = forbidden(inventory.reason) || invalidActor;
    const adminVerified = actor.status === "fulfilled" && actor.value?.success === true
      && actor.value.user?.id === userId && actor.value.user?.role === "ADMIN";
    const rows = !denied && inventory.value?.success === true && Array.isArray(inventory.value.inventory)
      ? inventory.value.inventory : null;
    const catalog = !denied && Array.isArray(products.value?.products) ? products.value.products : null;
    const capability = rows ? inventory.value.canManageInventory : undefined;
    current.canEdit = capability === true && !afterRejection;
    current.ids = new Set(rows?.map(row => row.id));
    setView(previous => ({
      state: denied ? "forbidden" : rows ? "ready" : "error",
      rows: rows ?? (!denied && adminVerified && !afterRejection ? previous.rows : null),
      catalog,
      canEdit: current.canEdit,
      confirmedReadOnly: capability === false,
    }));
    return Boolean(rows);
  }, [role, userId]);

  const refresh = useCallback(async (current = session.current) => {
    if (!current?.active || current.busy) return;
    current.busy = true;
    setPending("refresh");
    setOutcome(null);
    try {
      await load(current);
    } finally {
      current.busy = false;
      if (current.active) setPending(null);
    }
  }, [load]);

  useEffect(() => {
    const current = { active: true, busy: false, canEdit: false };
    session.current = current;
    const timer = setTimeout(() => void refresh(current), 0);
    return () => { current.active = false; clearTimeout(timer); session.current = null; };
  }, [refresh]);

  async function save(id, stock) {
    const current = session.current;
    if (!current?.active || current.busy || !current.canEdit || !current.ids.has(id)) return false;
    current.busy = true;
    setPending(id);
    setOutcome(null);
    try {
      try {
        const response = await productSizeApi.updateProductSize(id, stock);
        if (response?.success !== true) throw new Error("Unconfirmed stock update");
      } catch (error) {
        if (!current.active) return false;
        if (forbidden(error)) {
          current.canEdit = false;
          setView({ state: "checking-access", rows: null, catalog: null, canEdit: false });
          const refreshed = await load(current, { afterRejection: true });
          if (current.active && refreshed) {
            setOutcome({ type: "error", text: "The server denied the stock update. No change was confirmed." });
          }
          return false;
        }

        const status = error.response?.status;
        if (!status || status >= 500) {
          current.canEdit = false;
          setView(previous => ({ ...previous, state: "error", catalog: null, canEdit: false }));
          setOutcome({ type: "error", text: "The stock change could not be confirmed. Refresh inventory before trying again." });
        } else {
          setOutcome({ type: "error", text: "The server rejected this stock change. Your draft was kept." });
        }
        return false;
      }
      if (!current.active) return false;
      const refreshed = await load(current);
      if (current.active) setOutcome({
        type: "success",
        text: refreshed ? "Stock updated." : "The stock update was confirmed. Inventory could not refresh.",
      });
      return true;
    } finally {
      current.busy = false;
      if (current.active) setPending(null);
    }
  }

  return { view, pending, outcome, refresh, save };
}

import { useCallback, useEffect, useRef, useState } from "react";
import { productApi } from "../../../api/productApi";
import { productSizeApi } from "../../../api/productSizeApi";

export function useInventoryData() {
  const session = useRef(null);
  const [rows, setRows] = useState(null);
  const [products, setProducts] = useState(null);
  const [rowFailure, setRowFailure] = useState(null);
  const [productFailure, setProductFailure] = useState(false);
  const [pending, setPending] = useState({ kind: "refresh" });

  const read = useCallback(async current => {
    // The product lookup only supplies context and picker options. It can fail independently.
    const [inventory, catalog] = await Promise.allSettled([
      productSizeApi.getInventory(),
      productApi.getProducts({ limit: 200 }),
    ]);
    if (!current.active) return false;

    const validRows = inventory.status === "fulfilled" && Array.isArray(inventory.value.inventory);
    const validProducts = catalog.status === "fulfilled" && Array.isArray(catalog.value.products);
    if (validRows) setRows(inventory.value.inventory);
    if (validProducts) setProducts(catalog.value.products);
    current.stale = !validRows;
    current.productsStale = !validProducts;
    setRowFailure(validRows ? null : "read");
    setProductFailure(!validProducts);
    return validRows && validProducts;
  }, []);

  const refresh = useCallback(async (current = session.current) => {
    if (!current?.active || current.busy) return;
    current.busy = true;
    setPending({ kind: "refresh" });
    try {
      await read(current);
    } finally {
      current.busy = false;
      if (current.active) setPending(null);
    }
  }, [read]);

  useEffect(() => {
    const current = { active: true, stale: true, productsStale: true, busy: false };
    session.current = current;
    const timer = setTimeout(() => void refresh(current), 0);
    return () => {
      clearTimeout(timer);
      current.active = false;
      session.current = null;
    };
  }, [refresh]);

  const mutate = async (kind, id, request) => {
    const current = session.current;
    if (!current?.active || current.busy || current.stale || (kind === "add" && current.productsStale)) return null;
    current.busy = true;
    setPending({ kind, id });
    try {
      try {
        const response = await request();
        if (response?.success !== true) throw new Error("Unconfirmed inventory update");
      } catch (error) {
        const status = error.response?.status;
        const uncertain = !status || status >= 500;
        if (current.active && uncertain) {
          current.stale = true;
          setRowFailure("uncertain");
        }
        const message = error.response?.data?.message;
        return { success: false, uncertain, status, message, duplicate: message?.startsWith?.("All specified sizes already exist.") };
      }
      if (!current.active) return null;
      const refreshed = await read(current);
      return current.active ? { success: true, refreshed } : null;
    } finally {
      current.busy = false;
      if (current.active) setPending(null);
    }
  };

  return { rows, products, rowFailure, productFailure, pending, refresh, mutate };
}

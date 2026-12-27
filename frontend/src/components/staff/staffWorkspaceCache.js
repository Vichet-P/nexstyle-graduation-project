import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { staffOrderApi } from "../../api/staffOrderApi";

export const StaffWorkspaceContext = createContext(null);
export const useStaffWorkspace = () => useContext(StaffWorkspaceContext);
export const isForbidden = error => [401, 403].includes(error.response?.status);

const loading = { state: "loading", data: null };
const forbidden = { state: "forbidden", data: null };
const unavailable = { state: "error", data: null };

// Each permission domain owns its pending reads and its last confirmed responses.
function createReadCache(access) {
  const entries = new Map();
  const pending = new Map();
  const listeners = new Set();
  let revision = 0;
  let empty = access === "denied" ? forbidden : access === "unavailable" ? unavailable : loading;
  const notify = () => listeners.forEach(listener => listener());
  const get = key => entries.get(key) ?? empty;

  function clear(fallback) {
    pending.clear();
    entries.clear();
    empty = fallback;
    notify();
  }

  function load(key, request) {
    if (access !== "allowed") return Promise.resolve(empty);
    if (pending.has(key)) return pending.get(key);
    const previous = get(key);
    const promise = Promise.resolve().then(() => request(key, cache)).then(
      data => ({ state: "ready", data }),
      error => isForbidden(error) ? forbidden : previous.data
        ? { state: "stale", data: previous.data } : unavailable,
    ).then(result => {
      if (pending.get(key) !== promise) return get(key);
      if (result === forbidden) {
        clear(forbidden);
      } else {
        if (result.state === "ready") empty = loading;
        pending.delete(key);
        entries.delete(key);
        entries.set(key, result);
        // Bound retained search and pagination results within a long-lived session.
        if (entries.size > 64) {
          const oldest = [...entries.keys()].find(candidate =>
            candidate !== "overview" && candidate !== key && !pending.has(candidate));
          if (oldest !== undefined) entries.delete(oldest);
        }
        notify();
      }
      return result;
    });
    pending.set(key, promise);
    entries.set(key, previous.data ? { ...previous, refreshing: true } : loading);
    notify();
    return promise;
  }

  const cache = {
    get, load, deny: () => clear(forbidden),
    invalidate() { revision++; clear(loading); },
    revision: () => revision,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
  return cache;
}

export function createStaffWorkspaceCache(scope, ordersAccess, supportAccess) {
  let ordersSearch = "";
  return {
    scope, orders: createReadCache(ordersAccess), support: createReadCache(supportAccess),
    getOrdersSearch: () => ordersSearch,
    rememberOrdersSearch(search) { ordersSearch = search; },
  };
}

export function useWorkspaceRead(cache, key, request) {
  const snapshot = useSyncExternalStore(cache.subscribe, () => cache.get(key));
  const revision = useSyncExternalStore(cache.subscribe, cache.revision);
  const refresh = useCallback(() => cache.load(key, request), [cache, key, request]);
  useEffect(() => { void refresh(); }, [refresh, revision]);
  return { snapshot, refresh };
}

export async function readOrderList(key) {
  const response = await staffOrderApi.getOrders(JSON.parse(key));
  if (!response?.success || !Array.isArray(response.orders)) throw new Error("Invalid order list");
  return response;
}

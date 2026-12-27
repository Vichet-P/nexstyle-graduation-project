import { useEffect, useRef, useState } from "react";
import { staffOrderApi } from "../../../api/staffOrderApi";
import { buildOrderParams } from "./staffOrders.helpers";

import { isForbidden, readOrderList, useStaffWorkspace, useWorkspaceRead } from "../staffWorkspaceCache";

function useRead(key, revision, read, deny) {
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    if (key === null) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const data = await read(key);
        if (active) setSnapshot({ key, revision, state: "ready", data });
      } catch (error) {
        if (!active) return;
        const state = isForbidden(error) ? "forbidden" : error.response?.status === 404 ? "missing" : "error";
        if (state === "forbidden") deny();
        setSnapshot(previous => {
          const data = state === "error" && previous?.key === key ? previous.data : null;
          return { key, revision, state: data ? "stale" : state, data };
        });
      }
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [key, revision, read, deny]);
  if (snapshot?.key === key) {
    if (snapshot.revision === revision) return snapshot;
    if (snapshot.data) return { state: "refreshing", data: snapshot.data };
  }
  return { state: "loading", data: null };
}

async function readDetail(key) {
  const [id] = JSON.parse(key);
  const response = await staffOrderApi.getOrderDetail(id);
  if (!response?.success || response.order?.id !== id) throw new Error("Invalid order detail");
  return response.order;
}

export function useStaffOrderData(page, status, search, selectedId) {
  const { orders } = useStaffWorkspace();
  const query = JSON.stringify(buildOrderParams({ page, statusFilter: status, appliedSearch: search }));
  const { snapshot: list, refresh: refreshList } = useWorkspaceRead(orders, query, readOrderList);
  const [detailRevision, setDetailRevision] = useState(0);
  const [pending, setPending] = useState(null);
  const [result, setResult] = useState(null);
  const [accessRevision, setAccessRevision] = useState(0);
  const lock = useRef(false);
  const active = useRef(false);
  const denied = list.state === "forbidden";
  const detail = useRead(denied || selectedId === null ? null : JSON.stringify([selectedId, accessRevision]), detailRevision, readDetail, orders.deny);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  function refresh() {
    if (lock.current) return;
    if (denied) setAccessRevision(value => value + 1);
    void refreshList();
    if (selectedId !== null) setDetailRevision(value => value + 1);
  }

  async function mutate(id, action, evidence, codPaymentReceived = false) {
    if (lock.current || denied || detail.state !== "ready" || detail.data?.id !== id) return;
    lock.current = true;
    setPending(id);
    setResult(null);
    let lostAccess = false;
    try {
      const response = action === "RETURN" ? await staffOrderApi.confirmReturn(id, evidence)
        : await staffOrderApi.updateOrderStatus(id, action, codPaymentReceived);
      if (!response?.success) throw new Error("Unconfirmed order change");
      if (!active.current) return;
      setResult({ id, type: "success", text: action === "RETURN" ? "Return recorded." : "Order status updated." });
    } catch (error) {
      lostAccess = isForbidden(error);
      if (lostAccess) orders.deny();
      if (!active.current) return;
      const status = error.response?.status;
      const uncertain = !status || status >= 500;
      setResult({ id, type: "error", text: uncertain
        ? "The update could not be confirmed. Review refreshed order details before trying again."
        : "The server rejected the change. Review refreshed order details before trying again." });
    } finally {
      lock.current = false;
      if (!lostAccess) orders.invalidate();
      if (active.current) {
        setPending(null);
        setDetailRevision(value => value + 1);
      }
    }
  }

  return { list, detail, denied, pending, result, refresh, mutate };
}

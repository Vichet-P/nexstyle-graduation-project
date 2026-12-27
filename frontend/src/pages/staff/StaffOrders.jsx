import { useCallback, useRef } from "react";
import { RefreshCw } from "lucide-react";
import { useSearchParams } from "react-router";
import { useStaffWorkspace } from "../../components/staff/staffWorkspaceCache";
import { statusOptions } from "../../components/staff/orders/staffOrders.helpers";
import { useStaffOrderData } from "../../components/staff/orders/useStaffOrderData";
import StaffOrdersStats from "../../components/staff/orders/StaffOrdersStats";
import StaffOrdersFilters from "../../components/staff/orders/StaffOrdersFilters";
import StaffOrdersTable from "../../components/staff/orders/StaffOrdersTable";
import StaffOrderDetailDrawer from "../../components/staff/orders/StaffOrderDetailDrawer";
import "./staff-orders.css";

const positiveInteger = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;

function OrderWorkspace() {
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get("status")?.trim().toUpperCase();
  const status = statusOptions.includes(rawStatus) ? rawStatus : "ALL";
  const page = positiveInteger(params.get("page")) ?? 1;
  const selectedId = positiveInteger(params.get("orderId"));
  const search = (params.get("search") ?? "").trim();
  const { list, detail, denied, pending, result, refresh, mutate } = useStaffOrderData(page, status, search, selectedId);
  const headings = useRef(null);
  const opener = useRef(null);

  function change(values) {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(values)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setParams(next, { replace: true });
  }

  function open(id, trigger) {
    opener.current = trigger;
    change({ orderId: id });
  }

  const restoreFocus = useCallback(() => {
    const trigger = opener.current;
    (trigger?.isConnected ? trigger : headings.current)?.focus();
  }, []);

  const rows = denied ? null : list.data;
  const reading = !denied && (list.state === "loading" || list.refreshing);
  return <div className="staff-orders-page">
    <header className="so-page-heading">
      <div>
        <h1 tabIndex={-1} ref={headings}>Order Management</h1>
        <p className="so-caption">Review customer orders, payment, and fulfillment.</p>
      </div>
      <button type="button" className="nxs-action so-primary" onClick={refresh} disabled={Boolean(pending) || reading}>
        <RefreshCw size={16} aria-hidden="true" className={reading ? "motion-safe:animate-spin" : undefined} />
        {reading ? "Refreshing…" : "Refresh"}
      </button>
    </header>
    <StaffOrdersStats counts={rows?.statusCounts} status={status}
      onChange={value => change({ status: value === "ALL" ? null : value, page: null })} />
    <section className="so-panel" aria-label="Order queue">
      <StaffOrdersFilters key={search} appliedSearch={search} apply={value => change({ search: value, page: null })} />
      {denied ? <p className="so-state" role="alert">You do not have access to these orders.</p>
        : list.state === "loading" ? <p className="so-state" role="status">Loading staff orders…</p>
        : !rows ? <p className="so-state" role="alert">Orders could not load. Use Refresh to try again.</p>
        : <>
          {list.state === "stale" && <p className="so-state" role="status">Orders could not refresh. Showing the last loaded results.</p>}
          {rows.orders.length ? <StaffOrdersTable orders={rows.orders} pagination={rows.pagination}
            onPageChange={value => change({ page: value === 1 ? null : value })} onOpenOrderDetail={open} /> :
            <p className="so-state">No orders match this search and status.</p>}
        </>}
    </section>

    {selectedId !== null && <StaffOrderDetailDrawer key={selectedId} id={selectedId}
      detail={denied ? { state: "forbidden" } : detail}
      pending={pending} result={result?.id === selectedId ? result : null}
      close={() => change({ orderId: null })} restoreFocus={restoreFocus} refresh={refresh} mutate={mutate} />}
  </div>;
}

export default function StaffOrders() {
  const workspace = useStaffWorkspace();
  return <OrderWorkspace key={workspace.scope} />;
}

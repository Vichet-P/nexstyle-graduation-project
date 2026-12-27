import { RefreshCw } from "lucide-react";
import { useAuth, useNotification } from "../../hooks";
import {
  Metric, NotificationList, OrdersTable, OverviewPanel, OverviewState, SupportList,
} from "../../components/staff/overview/OverviewPanels";
import { count, isWaiting, money, queueHref } from "../../components/staff/overview/overviewPresentation";
import { queueStatuses, useStaffOverviewData } from "../../components/staff/overview/useStaffOverviewData";
import "./staff-overview.css";

const loading = { state: "loading" };
const stageLabels = { PENDING: "Pending orders", PREPARING: "Preparing orders", SHIPPED: "Shipped orders" };
const metricValue = state => state === "forbidden" ? "Restricted" : state === "loading" ? "…" : "Unavailable";
const timestamp = order => Date.parse(order.updatedAt || order.createdAt) || 0;

function queueOrders(parts) {
  const orders = new Map();
  for (const part of parts) {
    for (const order of part?.orders ?? []) {
      if (queueStatuses.includes(order.status) && timestamp(order) >= timestamp(orders.get(order.id) ?? {})) {
        orders.set(order.id, order);
      }
    }
  }
  return [...orders.values()].sort((first, second) => timestamp(second) - timestamp(first)).slice(0, 8);
}

function completionSummary(completed) {
  const { data, state } = completed;
  const history = "Historical completions were not backfilled.";
  if (!data) return { value: metricValue(state), detail: `Vietnam business day (UTC+7). ${history}` };
  const prefix = state === "stale" ? "Last loaded totals. " : "";
  return {
    value: count(data.completedOrderCount),
    detail: `${prefix}${money(data.paidRevenue)} paid revenue · UTC+7. ${history}`,
  };
}

function OperationsOverview() {
  const { data, busy, refresh } = useStaffOverviewData();
  const { notifications, unreadCount, loaded, loading: alertsLoading, loadError, fetchNotifications } = useNotification();
  const recent = data?.orders.recent ?? loading;
  const counts = data?.orders.counts ?? loading;
  const completed = data?.orders.completed ?? loading;
  const support = data?.support ?? loading;
  const stages = queueStatuses.map(status => data?.orders[status] ?? loading);
  const queue = queueOrders(stages.map(stage => stage.data));
  const queueAvailable = stages.some(stage => stage.data);
  const partialQueue = queueAvailable && stages.some(stage => stage.state !== "ready");
  const queueState = queueAvailable ? "ready" : stages[0].state;
  const orderLinkAllowed = Object.values(data?.orders ?? {}).some(result => result.state === "ready");
  const completion = completionSummary(completed);
  const sections = [...Object.values(data?.orders ?? {}), support];
  const stale = sections.some(result => result.state === "stale");
  const loadFailed = sections.some(result => result.state === "error");
  const waiting = support.data?.messages.filter(isWaiting).length;

  return <div className="staff-overview">
    <header className="sov-header">
      <div>
        <h1>Operations Overview</h1>
        <p className="sov-muted">Monitor fulfillment, support messages, and operational notifications.</p>
      </div>
      <button type="button" className="nxs-action sov-refresh" disabled={busy}
        onClick={() => void refresh(() => fetchNotifications({ refresh: true }))}>
        <RefreshCw size={16} aria-hidden="true" />{busy ? "Refreshing…" : "Refresh"}
      </button>
    </header>

    {busy && !data && <p className="sov-info" role="status">Checking access and loading overview data…</p>}
    {(stale || loadFailed) && <p className="sov-info" role="status">
      Some data could not load. {stale && "Showing the last loaded data where available. "}Use Refresh to try again.
    </p>}

    <div className="sov-metrics" aria-label="Operations metrics">
      {queueStatuses.map(status => {
        const value = counts.data?.[status.toLowerCase()];
        return <Metric key={status} title={stageLabels[status]} value={counts.data ? count(value) : metricValue(counts.state)}
          detail={counts.state === "stale" ? "Last loaded order count" : "Current fulfillment status"}
          link={orderLinkAllowed ? queueHref(status) : undefined} />;
      })}
      <Metric title="Completed today" value={completion.value} detail={completion.detail} />
      <Metric title="Support waiting" value={support.data ? count(waiting) : metricValue(support.state)}
        detail={support.state === "stale" ? "Last loaded unread tickets without a staff reply" : "Unread tickets without a staff reply"}
        link={support.data ? "/staff/support" : undefined} />
    </div>

    <div className="sov-grid">
      <div className="sov-stack">
        <OverviewPanel title="Orders requiring attention" link={orderLinkAllowed ? queueHref("PENDING") : undefined} action="View queue"
          note="Recent pending, preparing, and shipped orders. Open an order to review it.">
          {partialQueue && <p className="sov-info">The queue is incomplete or includes last loaded entries.</p>}
          {queue.length ? <OrdersTable orders={queue} name="Order queue" />
            : <OverviewState state={queueState} empty={partialQueue ? "No entries in the available queue data." : "No orders in the queue."} />}
        </OverviewPanel>

        <OverviewPanel title="Recent orders" link={orderLinkAllowed ? "/staff/orders" : undefined} action="All orders">
          {recent.state === "stale" && <p className="sov-info">Showing the last loaded orders.</p>}
          {recent.data?.orders.length ? <OrdersTable orders={recent.data.orders} name="Recent orders" />
            : <OverviewState state={recent.state} empty="No recent orders found." />}
        </OverviewPanel>
      </div>

      <div className="sov-stack">
        <OverviewPanel title="Latest notifications" link="/staff/notifications" action="View alerts"
          note={loaded ? `${count(unreadCount)} unread notifications` : undefined}>
          {loadError && loaded && <p className="sov-info">Could not refresh. Showing the last loaded notifications.</p>}
          {loaded && notifications.length ? <NotificationList notifications={notifications} />
            : <OverviewState state={loadError && !loaded ? "error" : !loaded || alertsLoading ? "loading" : "ready"} empty="No notifications yet." />}
        </OverviewPanel>
        <OverviewPanel title="Recent support messages" link={support.data ? "/staff/support" : undefined} action="Open support">
          {support.data?.messages.length ? <SupportList messages={support.data.messages} />
            : <OverviewState state={support.state} empty="No recent support messages." />}
        </OverviewPanel>
      </div>
    </div>
  </div>;
}

export default function StaffOverview() {
  const { user, isAuthenticated } = useAuth();
  return isAuthenticated && user ? <OperationsOverview key={`${user.id}:${user.role}`} /> : null;
}

import { staffOrderApi } from "../../../api/staffOrderApi";
import { supportApi } from "../../../api/supportApi";
import { readOrderList, useStaffWorkspace, useWorkspaceRead } from "../staffWorkspaceCache";

export const queueStatuses = ["PENDING", "PREPARING", "SHIPPED"];
const validCount = value => Number.isSafeInteger(value) && value >= 0;
const orderSections = ["recent", ...queueStatuses, "completed", "counts"];

async function readCompletion() {
  const result = await staffOrderApi.getCompletionSummary();
  if (!result?.success || !validCount(result.completedOrderCount) || !validCount(result.paidRevenue)) {
    throw new Error("Invalid completion summary");
  }
  return result;
}

async function readSupport() {
  const result = await supportApi.getMessages();
  if (!result?.success || !Array.isArray(result.messages)) throw new Error("Invalid support inbox");
  return result;
}

async function readOverviewOrders(_key, cache) {
  const responses = await Promise.all([
    cache.load(JSON.stringify({ page: 1, limit: 8 }), readOrderList),
    ...queueStatuses.map(status => cache.load(JSON.stringify({ page: 1, limit: 5, status }), readOrderList)),
    cache.load("completion", readCompletion),
  ]);
  const previous = cache.get("overview").data;
  const results = responses.map((response, index) => {
    const last = previous?.[orderSections[index]];
    return response.state === "error" && last?.data ? { state: "stale", data: last.data } : response;
  });
  const validCounts = results.filter(result =>
    queueStatuses.every(status => validCount(result.data?.statusCounts?.[status.toLowerCase()])));
  const source = validCounts.find(result => result.state === "ready") ?? validCounts[0];
  const previousCounts = previous?.counts.data;
  const counts = source ? { state: source.state, data: source.data.statusCounts }
    : previousCounts ? { state: "stale", data: previousCounts } : { state: "error" };
  results.push(counts);
  return Object.fromEntries(orderSections.map((section, index) => [section, results[index]]));
}

export function useStaffOverviewData() {
  const workspace = useStaffWorkspace();
  const orders = useWorkspaceRead(workspace.orders, "overview", readOverviewOrders);
  const support = useWorkspaceRead(workspace.support, "support", readSupport);
  const reading = result => result.state === "loading" || result.refreshing;
  const busy = Boolean(reading(orders.snapshot) || reading(support.snapshot));
  const data = !orders.snapshot.data && orders.snapshot.state === "loading" && support.snapshot.state === "loading"
    ? null : {
      orders: orders.snapshot.data ?? Object.fromEntries(orderSections.map(key => [key, orders.snapshot])),
      support: support.snapshot,
    };
  function refresh(refreshNotifications) {
    return Promise.all([orders.refresh(), support.refresh(), refreshNotifications?.()]);
  }
  return { data, busy, refresh };
}

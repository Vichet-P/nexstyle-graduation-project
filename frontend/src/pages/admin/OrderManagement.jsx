import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { FiChevronLeft, FiChevronRight, FiDownload, FiRefreshCcw, FiSearch } from "react-icons/fi";
import { adminOrderApi } from "../../api/adminOrderApi";
import AdminCommerceReview from "../../components/admin/orders/AdminCommerceReview";
import AdminOrderDetail, { OrderStatus } from "../../components/admin/orders/AdminOrderDetail";
import {
  formatDate, getCustomerEmail, getCustomerName, getCustomerPhone, getDeliveryLabel, getPaymentMethodLabel,
} from "../../components/staff/orders/staffOrders.helpers";
import {
  deliveryLabel, lineCountLabel, orderVariantSummary, ORDER_STATUSES, orderDate, orderMoney, orderStatusLabels, paymentLabel, paymentStatusLabels,
} from "../../utils/orderPresentation";
import { csvCell } from "../../utils/csv";
import "./admin-orders.css";

const PAGE_SIZE = 10;
const EXPORT_PAGE_SIZE = 50;
const deliveryOptions = { DELIVERY: "Home delivery", PICKUP: "Store pickup" };
const lifecycleErrors = new Set([
  "This order is not awaiting a return, or its return was already confirmed.",
  "Confirm that the entire order was physically received and is resellable.",
  "Provide an evidence note of 10 to 2000 characters.",
  "The selected allocation classification is not valid for this order.",
  "This order has already been classified.",
  "This order needs an administrator to verify its allocation history.",
  "No verified successful payment receipt exists.",
  "The recorded receipt does not match this order. Manual payment review is required.",
  "Payment arrived after the reservation deadline and requires manual review.",
  "This allocation cannot be fulfilled automatically.",
  "This order cannot be cancelled.",
  "Confirm receipt of COD payment before completing the order.",
  "Invalid status transition",
  "Inventory could not be restored. No changes were committed.",
  "An ordered product size is missing. No changes were committed.",
  "Permission denied",
]);

function validOption(value, choices) {
  const upper = value?.trim().toUpperCase();
  return choices.includes(upper) ? upper : "";
}

function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function downloadOrders(orders, status, payment) {
  const rows = [
    ["Order ID", "Customer", "Email", "Phone", "Delivery", "Payment Method", "Payment Status", "Total", "Order Status", "Created At"],
    ...orders.map((order) => [
      `#${order.id}`, getCustomerName(order), getCustomerEmail(order), getCustomerPhone(order),
      getDeliveryLabel(order.deliveryMethod), getPaymentMethodLabel(order.paymentMethod),
      order.paymentStatus, order.totalAmount, order.status, formatDate(order.createdAt),
    ]),
  ];
  const file = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `orders-${(status || "all").toLowerCase()}-${(payment || "all").toLowerCase()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function OrderFilter({ id, label, value, options, onChange }) {
  return (
    <div className="nx-order-filter">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="nx-admin-control" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">All</option>
        {Object.entries(options).map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
    </div>
  );
}

function OrderTable({ orders, openOrder }) {
  return (
    <div className="nx-admin-table-scroll nx-orders-scroll" tabIndex={0} role="region" aria-label="Orders table">
      <table className="nx-admin-table">
        <thead><tr>
          {["Order", "Customer", "Placed", "Delivery", "Payment method", "Payment", "Fulfillment", "Total"].map((label) => (
            <th key={label} scope="col">{label}</th>
          ))}
        </tr></thead>
        <tbody>{orders.map((order) => (
          <tr key={order.id}>
            <th scope="row">
              <button type="button" className="nx-order-link"
                aria-label={`View order #${order.id}`} onClick={() => openOrder(order.id)}>#{order.id}</button>
              <div className="nx-order-muted">{lineCountLabel(order._count?.orderItems ?? order.itemsCount)}</div>
              {order.orderItems?.length > 0 && <div className="nx-order-muted nx-order-variants">{orderVariantSummary(order.orderItems)}</div>}
            </th>
            <td>{getCustomerName(order)}</td>
            <td>{orderDate(order.createdAt)}</td>
            <td>{deliveryLabel(order.deliveryMethod)}</td>
            <td>{paymentLabel(order.paymentMethod, order.deliveryMethod)}</td>
            <td><OrderStatus value={order.paymentStatus} payment /></td>
            <td><OrderStatus value={order.status} /></td>
            <td className="nx-order-table-total">{orderMoney(order.totalAmount)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default function OrderManagement() {
  const [params, setParams] = useSearchParams();
  const status = validOption(params.get("status"), ORDER_STATUSES);
  const paymentStatus = validOption(params.get("payment"), Object.keys(paymentStatusLabels));
  const deliveryMethod = validOption(params.get("deliveryMethod"), Object.keys(deliveryOptions));
  const search = params.get("search")?.trim() ?? "";
  const page = positiveInteger(params.get("page"), 1);
  const orderId = positiveInteger(params.get("orderId"), null);
  const listKey = JSON.stringify([status, paymentStatus, deliveryMethod, search, page]);
  const [searchInput, setSearchInput] = useState(search);
  const [revision, setRevision] = useState(0);
  const [retryDetail, setRetryDetail] = useState(0);
  const [list, setList] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const mutationLock = useRef(false);
  const exportLock = useRef(false);
  const detailVersion = `${revision}:${retryDetail}`;

  useEffect(() => {
    const restoreSearch = () => setSearchInput(new URLSearchParams(window.location.search).get("search")?.trim() ?? "");
    window.addEventListener("popstate", restoreSearch);
    return () => window.removeEventListener("popstate", restoreSearch);
  }, []);

  useEffect(() => {
    let ignore = false;
    adminOrderApi.getOrders({
      page, limit: PAGE_SIZE, status: status || undefined, paymentStatus: paymentStatus || undefined,
      deliveryMethod: deliveryMethod || undefined, search: search || undefined,
    }).then((data) => {
      if (ignore) return;
      if (!data.success || !Array.isArray(data.orders) || !data.pagination) throw new Error("Invalid orders response");
      setList({ key: listKey, revision, data });
    }).catch(() => {
      if (!ignore) setList((previous) => ({
        key: listKey, revision, failed: true, data: previous?.key === listKey ? previous.data : null,
      }));
    });
    return () => { ignore = true; };
  }, [deliveryMethod, listKey, page, paymentStatus, revision, search, status]);

  useEffect(() => {
    if (!orderId) return;
    let ignore = false;
    adminOrderApi.getOrderDetail(orderId).then((data) => {
      if (ignore) return;
      if (!data.success) throw new Error("Invalid order response");
      setDetail({ id: orderId, version: detailVersion, order: data.order, error: data.order ? "" : "Order not found." });
    }).catch((error) => {
      if (ignore) return;
      const status = error.response?.status;
      const restricted = status === 401 || status === 403;
      setDetail((previous) => ({
        id: orderId, version: detailVersion,
        order: !restricted && status !== 404 && previous?.id === orderId ? previous.order : null,
        error: restricted ? "You do not have access to this order." : status === 404 ? "Order not found." : "Could not load order details.",
      }));
    });
    return () => { ignore = true; };
  }, [detailVersion, orderId]);

  const current = list?.key === listKey ? list : null;
  const listLoading = current?.revision !== revision;
  const data = current?.data;
  const currentDetail = detail?.id === orderId ? detail : null;
  const detailLoading = currentDetail?.version !== detailVersion;
  const filtered = Boolean(status || paymentStatus || deliveryMethod || search);

  function updateParams(changes) {
    // BrowserRouter updates history before rendering. Merge into the latest URL for rapid changes.
    const previous = new URLSearchParams(window.location.search);
    const next = new URLSearchParams(previous);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, String(value));
      else next.delete(key);
    }
    if (next.toString() === previous.toString()) return;
    setParams(next, { replace: true });
  }

  function openOrder(id) {
    setRetryDetail((value) => value + 1);
    updateParams({ orderId: id });
  }

  function refresh() {
    setRevision((value) => value + 1);
  }

  async function runAction(id, kind, request, setFeedback, success, failure) {
    if (mutationLock.current) return;
    mutationLock.current = true;
    setBusy({ id, kind });
    try {
      const response = await request();
      if (!response?.success) throw new Error("Unconfirmed order action");
      setFeedback({ message: typeof success === "function" ? success(response) : success });
      refresh();
    } catch (error) {
      const message = error.response?.data?.message;
      setFeedback({
        failed: true,
        message: lifecycleErrors.has(message) ? message : failure,
      });
      if (kind === "fulfillment") refresh();
    } finally {
      mutationLock.current = false;
      setBusy(null);
    }
  }

  async function exportOrders() {
    if (exportLock.current) return;
    exportLock.current = true;
    setExporting(true);
    setExportError("");
    try {
      const filters = {
        status: status || undefined, paymentStatus: paymentStatus || undefined,
        deliveryMethod: deliveryMethod || undefined, search: search || undefined, limit: EXPORT_PAGE_SIZE,
      };
      const orders = [];
      let pages = 1;
      for (let index = 1; index <= pages; index += 1) {
        const result = await adminOrderApi.getOrders({ ...filters, page: index });
        if (!result?.success || !Array.isArray(result.orders) || !Number.isSafeInteger(result.pagination?.pages)) {
          throw new Error("Invalid export response");
        }
        if (index === 1) pages = result.pagination.pages;
        orders.push(...result.orders);
      }
      downloadOrders(orders, status, paymentStatus);
    } catch {
      setExportError("The export could not be completed. Try again.");
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  }

  return (
    <div className="nx-admin-orders">
      <header className="nx-orders-header">
        <div>
          <h1 className="nx-admin-page-title">Orders</h1>
          <p className="nx-order-muted">Track fulfillment and payment, and review orders that need attention.</p>
        </div>
        <div className="nx-admin-toolbar">
          <button type="button" className="nx-admin-button nx-orders-secondary" disabled={listLoading || Boolean(busy)} onClick={refresh}>
            <FiRefreshCcw aria-hidden="true" /> Refresh
          </button>
          <button type="button" className="nx-admin-button nx-admin-button--primary"
            disabled={!data?.pagination.total || listLoading || current?.failed || exporting}
            onClick={exportOrders} aria-describedby="nx-orders-export-scope">
            <FiDownload aria-hidden="true" /> {exporting ? "Preparing CSV…" : "Export matching orders"}
          </button>
        </div>
      </header>

      <section className="nx-admin-panel nx-order-catalog" aria-labelledby="nx-order-list-title">
        <div className="nx-orders-filters">
          <div className="nx-orders-header">
            <div>
              <h2 id="nx-order-list-title" className="nx-admin-section-title">Order list</h2>
              {data && <p className="nx-order-muted">{data.pagination.total} matching {data.pagination.total === 1 ? "order" : "orders"} · Newest first</p>}
            </div>
            <p className="nx-order-muted" id="nx-orders-export-scope">CSV includes all matching pages.</p>
          </div>
          <form className="nx-orders-search" onSubmit={(event) => {
            event.preventDefault();
            updateParams({ search: searchInput.trim(), page: "" });
          }}>
            <div className="nx-order-filter">
              <label htmlFor="nx-orders-search">Search orders</label>
              <input id="nx-orders-search" name="search" type="search" className="nx-admin-control"
                value={searchInput} onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Order ID, customer or contact details" />
            </div>
            <button type="submit" className="nx-admin-button nx-orders-secondary"><FiSearch aria-hidden="true" /> Search</button>
          </form>
          <div className="nx-orders-filter-grid">
            <OrderFilter id="nx-order-fulfillment" label="Fulfillment status" value={status}
              options={orderStatusLabels} onChange={(value) => updateParams({ status: value, page: "" })} />
            <OrderFilter id="nx-order-payment" label="Payment status" value={paymentStatus}
              options={paymentStatusLabels} onChange={(value) => updateParams({ payment: value, page: "" })} />
            <OrderFilter id="nx-order-delivery" label="Delivery method" value={deliveryMethod}
              options={deliveryOptions} onChange={(value) => updateParams({ deliveryMethod: value, page: "" })} />
          </div>
          {filtered && (
            <button type="button" className="nx-admin-button nx-orders-secondary nx-orders-reset"
              onClick={() => {
                setSearchInput("");
                updateParams({ search: "", payment: "", status: "", deliveryMethod: "", page: "" });
              }}>
              Clear filters
            </button>
          )}
        </div>

        {exportError && <p className="nx-order-notice" data-tone="error" role="alert">{exportError}</p>}
        {listLoading && <p className="nx-order-notice" role="status">{data ? "Refreshing orders…" : "Loading orders…"}</p>}
        {!listLoading && current?.failed && (
          <div className="nx-order-notice" data-tone="error">
            <p role="alert">{data ? "Could not refresh orders. Showing the last loaded results." : "Could not load orders."}</p>
            <button className="nx-admin-button nx-orders-secondary" type="button" onClick={refresh}>Retry orders</button>
          </div>
        )}
        {data?.orders.length > 0 && (
          <>
            <p className="nx-order-scroll-hint">Scroll to see all columns.</p>
            <OrderTable orders={data.orders} openOrder={openOrder} />
          </>
        )}
        {!listLoading && !current?.failed && data && data.orders.length === 0 && (
          <div className="nx-admin-state">
            <h3>{data.pagination.total ? "No orders on this page" : filtered ? "No matching orders" : "No orders yet"}</h3>
            {filtered && <p>Try a different search or clear the current filters.</p>}
          </div>
        )}
        {data && (data.pagination.pages > 1 || page > 1) && (
          <nav className="nx-order-pagination" aria-label="Order pages">
            <span>{page > data.pagination.pages ? `Last page: ${data.pagination.pages}` : `Page ${page} of ${data.pagination.pages}`}</span>
            <div className="nx-admin-toolbar">
              <button type="button" className="nx-admin-button nx-orders-secondary" disabled={page <= 1 || listLoading}
                onClick={() => updateParams({ page: Math.min(page - 1, data.pagination.pages) })}>
                <FiChevronLeft aria-hidden="true" /> Previous
              </button>
              <button type="button" className="nx-admin-button nx-orders-secondary" disabled={page >= data.pagination.pages || listLoading}
                onClick={() => updateParams({ page: page + 1 })}>
                Next <FiChevronRight aria-hidden="true" />
              </button>
            </div>
          </nav>
        )}
      </section>

      <AdminCommerceReview revision={revision} busy={busy} runAction={runAction} />

      {orderId && <AdminOrderDetail id={orderId} key={orderId} order={currentDetail?.order}
        loading={detailLoading} error={!detailLoading ? currentDetail?.error : null}
        busy={busy} runAction={runAction} onClose={() => updateParams({ orderId: "" })}
        onRetry={() => setRetryDetail((value) => value + 1)} />}
    </div>
  );
}

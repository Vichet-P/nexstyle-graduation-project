import { useEffect, useId, useState } from "react";
import { FiAlertTriangle, FiRefreshCcw } from "react-icons/fi";
import { staffOrderApi } from "../../../api/staffOrderApi";
import { orderDate, orderMoney } from "../../../utils/orderPresentation";
import { OrderFacts, OrderStatus } from "./AdminOrderDetail";

const inventoryOptions = ["NONE", "COMMITTED", "RELEASED", "RETURN_PENDING"];
const promotionOptions = ["NONE", "HELD", "CONSUMED", "RELEASED"];
const REVIEW_PAGE_SIZE = 25;

function AllocationField({ label, value, onChange, options, disabled }) {
  const id = useId();
  return (
    <div className="nx-order-filter">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="nx-admin-control" value={value}
        onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        <option value="">Select verified history</option>
        {(options.includes(value) || !value ? options : [value, ...options]).map((state) => (
          <option key={state}>{state}</option>
        ))}
      </select>
    </div>
  );
}

function ReviewOrder({ order, busy, loading, runAction, onSuccess }) {
  const [inventory, setInventory] = useState("");
  const [promotion, setPromotion] = useState("");
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState(null);
  const id = useId();
  const inventoryUnknown = order.inventoryAllocationState === "LEGACY_UNKNOWN";
  const promotionUnknown = order.promotionAllocationState === "LEGACY_UNKNOWN";
  const unknown = inventoryUnknown || promotionUnknown;
  const chosenInventory = inventoryUnknown ? inventory : order.inventoryAllocationState;
  const chosenPromotion = promotionUnknown ? promotion : order.promotionAllocationState;
  const receipts = (order.transactions ?? []).filter((receipt) =>
    receipt.paymentMethod === "VNPAY" && receipt.responseCode === "00",
  );
  const pendingReceipt = order.status === "PENDING" && receipts.length > 0;
  const canCancelCaptured = ["NONE", "RESERVED", "COMMITTED"].includes(order.inventoryAllocationState);
  const evidenceValid = note.trim().length >= 10 && note.length <= 2000;
  const disabled = Boolean(busy) || loading;
  const working = busy?.id === order.id;
  const evidenceAvailable = unknown || pendingReceipt;

  async function perform(kind, request, success, failure) {
    setFeedback(null);
    await runAction(order.id, kind, request, (result) => {
      setFeedback(result);
      if (!result.failed) onSuccess({ id: order.id, message: result.message });
    }, success, failure);
  }

  return (
    <article className="nx-review-order">
      <header className="nx-review-order-header">
        <h3>Order #{order.id}</h3>
        <div className="nx-admin-toolbar">
          <OrderStatus value={order.status} />
          <span className="nx-order-muted">Payment</span><OrderStatus value={order.paymentStatus} payment />
        </div>
      </header>
      <OrderFacts entries={[
        ["Inventory", order.inventoryAllocationState],
        ["Promotion", order.promotionAllocationState],
        ["Cart consumption", order.cartConsumptionState],
        ...(order.reservationExpiresAt ? [["Reservation deadline", orderDate(order.reservationExpiresAt)]] : []),
      ]} />
      {unknown && (
        <p className="nx-order-notice" data-tone="warning">
          Legacy allocation is unverified. Classification records evidence and leaves stock, promotion counters and cart contents unchanged.
        </p>
      )}
      {receipts.length > 0 && (
        <div className="nx-review-receipts">
          <h4>Recorded VNPay receipts</h4>
          <ul>{receipts.map((receipt) => (
            <li key={receipt.id}>
              <strong>{receipt.transactionNo}</strong>
              <span>{orderMoney(receipt.amount)} · {orderDate(receipt.createdAt)}</span>
              <span>{receipt.transactionNo === order.transactionId ? "Applied to the order" : "Not applied to fulfillment"}</span>
            </li>
          ))}</ul>
        </div>
      )}
      {evidenceAvailable && (
        <div className="nx-order-filter">
          <label htmlFor={id}>Evidence for order {order.id}</label>
          <textarea id={id} className="nx-admin-control" rows={2} maxLength={2000} value={note}
            disabled={disabled} aria-describedby={`${id}-hint`} onChange={(event) => setNote(event.target.value)} />
          <p className="nx-order-muted" id={`${id}-hint`}>10 to 2000 characters. Required for classification or cancellation.</p>
        </div>
      )}
      {unknown && (
        <div className="nx-review-classification">
          <AllocationField label="Verified inventory history" value={chosenInventory ?? ""}
            onChange={setInventory} options={inventoryOptions} disabled={!inventoryUnknown || disabled} />
          <AllocationField label="Verified promotion history" value={chosenPromotion ?? ""}
            onChange={setPromotion} options={promotionOptions} disabled={!promotionUnknown || disabled} />
          <button type="button" className="nx-admin-button nx-orders-secondary"
            disabled={disabled || !chosenInventory || !chosenPromotion || !evidenceValid}
            onClick={() => perform("classify", () => staffOrderApi.classifyLegacy(order.id, {
              inventoryAllocationState: chosenInventory, promotionAllocationState: chosenPromotion, note,
            }), "Verified allocation classification recorded.", "Could not save the allocation classification.")}>
            {working && busy.kind === "classify" ? "Recording classification…" : "Record verified classification"}
          </button>
        </div>
      )}
      {pendingReceipt && (
        <div className="nx-admin-toolbar">
          <button type="button" className="nx-admin-button nx-orders-secondary" disabled={disabled || unknown}
            onClick={() => perform("retry", () => staffOrderApi.retrySettlement(order.id),
              (response) => response.settled === false ? "Receipt retained. Manual review is still required." : "Recorded payment settled.",
              "Could not reconcile the recorded payment.")}>
            {working && busy.kind === "retry" ? "Checking recorded payment…" : "Retry eligible recorded payment"}
          </button>
          <button type="button" className="nx-admin-button nx-orders-secondary nx-orders-danger"
            disabled={disabled || unknown || !canCancelCaptured || !evidenceValid}
            onClick={() => {
              if (window.confirm("Cancel this order and release eligible inventory? Any refund or reward adjustment must be handled manually.")) {
                perform("cancel", () => staffOrderApi.cancelCaptured(order.id, note),
                  "Order cancelled for manual refund review.", "Could not cancel the order.");
              }
            }}>
            {working && busy.kind === "cancel" ? "Cancelling order…" : "Cancel for manual refund review"}
          </button>
        </div>
      )}
      {feedback && (
        <p className="nx-order-notice" data-tone={feedback.failed ? "error" : "success"}
          role={feedback.failed ? "alert" : "status"}>{feedback.message}</p>
      )}
      {order.lifecycleEvents?.length > 0 && (
        <div className="nx-review-events">
          <h4>Recorded activity</h4>
          <ul>{order.lifecycleEvents.map((event) => (
            <li key={event.id}>
              <strong>{event.kind.replaceAll("_", " ")}</strong>
              <p className="nx-order-muted">{orderDate(event.createdAt)} · {event.actorId == null ? "System" : `Actor #${event.actorId}`}</p>
              {event.note && <p>{event.note}</p>}
            </li>
          ))}</ul>
        </div>
      )}
    </article>
  );
}

export default function AdminCommerceReview({ revision, busy, runAction }) {
  const [request, setRequest] = useState(null);
  const [result, setResult] = useState(null);
  const [lastSuccess, setLastSuccess] = useState(null);

  useEffect(() => {
    if (!request) return;
    let ignore = false;
    staffOrderApi.getCommerceReview(request.page).then((data) => {
      if (ignore) return;
      if (!data.success || !Array.isArray(data.orders)) throw new Error("Invalid commerce review response");
      setResult({ request, revision, orders: data.orders });
    }).catch(() => {
      if (!ignore) setResult((previous) => ({
        request, revision, failed: true,
        orders: previous?.request.page === request.page ? previous.orders : null,
      }));
    });
    return () => { ignore = true; };
  }, [request, revision]);

  const page = request?.page ?? 1;
  const rows = result?.request.page === page ? result.orders : null;
  const loading = Boolean(request && (result?.request !== request || result.revision !== revision));
  const failed = !loading && result?.failed;
  const disabled = Boolean(busy) || loading;

  return (
    <section className="nx-admin-panel nx-review" aria-labelledby="nx-review-title">
      <header className="nx-orders-header">
        <div>
          <h2 className="nx-admin-section-title" id="nx-review-title"><FiAlertTriangle aria-hidden="true" /> Payment and allocation review</h2>
          <p className="nx-order-muted">Review recorded captures, expired reservations and legacy allocations. Refunds and reward adjustments require manual handling.</p>
        </div>
        <button type="button" className="nx-admin-button nx-orders-secondary" disabled={disabled}
          onClick={() => setRequest({ page })}>
          <FiRefreshCcw aria-hidden="true" /> {request ? "Refresh review queue" : "Load review queue"}
        </button>
      </header>
      {loading && <p role="status" className="nx-order-notice">{rows ? "Refreshing review queue…" : "Loading review queue…"}</p>}
      {failed && <p role="alert" className="nx-order-notice" data-tone="error">
        {rows ? "Could not refresh the review queue. Showing the last loaded results." : "Could not load the review queue."}
      </p>}
      {lastSuccess && rows && !rows.some((order) => order.id === lastSuccess.id) && (
        <p className="nx-order-notice" data-tone="success" role="status">Order #{lastSuccess.id}. {lastSuccess.message}</p>
      )}
      {rows?.map((order) => <ReviewOrder key={order.id} order={order} busy={busy} loading={loading || failed}
        runAction={runAction} onSuccess={setLastSuccess} />)}
      {rows?.length === 0 && !loading && !failed && <p className="nx-order-muted">No orders require review on this page.</p>}
      {rows && (page > 1 || rows.length === REVIEW_PAGE_SIZE) && (
        <nav className="nx-order-pagination" aria-label="Review pages">
          <span>Page {page}</span>
          <div className="nx-admin-toolbar">
            <button type="button" className="nx-admin-button nx-orders-secondary" disabled={disabled || page <= 1}
              onClick={() => setRequest({ page: page - 1 })}>Previous</button>
            <button type="button" className="nx-admin-button nx-orders-secondary" disabled={disabled || rows.length < REVIEW_PAGE_SIZE}
              onClick={() => setRequest({ page: page + 1 })}>Next</button>
          </div>
        </nav>
      )}
    </section>
  );
}

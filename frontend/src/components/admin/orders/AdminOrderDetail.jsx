import { useEffect, useRef, useState } from "react";
import { FiPackage, FiX } from "react-icons/fi";
import { staffOrderApi } from "../../../api/staffOrderApi";
import { actions, actionDescription, eligibleActions, requiresCodReceipt } from "../../staff/orders/staffOrderPresentation";
import { getOrderItemImage } from "../../staff/orders/staffOrders.helpers";
import {
  contactLabel, deliveryLabel, orderDate, orderMoney, orderStatusLabels,
  paymentLabel, paymentStatusLabels, purchasedVariantLabel,
} from "../../../utils/orderPresentation";

const tones = {
  PENDING: "warning", PREPARING: "info", SHIPPED: "info", COMPLETED: "success",
  CANCELLED: "error", PAID: "success", FAILED: "error",
};

export function OrderStatus({ value, payment = false }) {
  const labels = payment ? paymentStatusLabels : orderStatusLabels;
  return (
    <span className={`nx-admin-status${tones[value] ? ` nx-admin-status--${tones[value]}` : ""}`}>
      {labels[value] ?? value ?? "Not recorded"}
    </span>
  );
}

export function OrderFacts({ entries }) {
  return (
    <dl className="nx-order-facts">
      {entries.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value ?? "Not recorded"}</dd></div>
      ))}
    </dl>
  );
}

function Section({ title, children }) {
  return (
    <section className="nx-admin-panel nx-order-detail-section">
      <h3 className="nx-admin-section-title">{title}</h3>
      {children}
    </section>
  );
}

function ItemPhoto({ src }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="nx-order-item-photo">
      {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> :
        <FiPackage role="img" aria-label="No product photograph" />}
    </span>
  );
}

function OrderItems({ order }) {
  const items = order.orderItems ?? order.items ?? [];
  if (!items.length) return <p className="nx-order-muted">No order lines were returned.</p>;

  return (
    <ul className="nx-order-items">
      {items.map((item, index) => {
        const image = getOrderItemImage(item);
        const price = item.price;
        const quantity = item.quantity;
        const computed = Number(price) * Number(quantity);
        const lineTotal = item.lineTotal ?? (price != null && price !== "" && quantity != null &&
          Number.isSafeInteger(computed) ? computed : null);
        return (
          <li key={item.id ?? index}>
            <ItemPhoto key={image} src={image} />
            <div>
              <strong>{item.name || item.product?.name || `Product #${item.productId ?? "—"}`}</strong>
              <p className="nx-order-muted">{purchasedVariantLabel(item) || "Size not recorded"} · Qty {quantity ?? "not recorded"}</p>
              <p className="nx-order-muted">Unit price {orderMoney(price)}</p>
            </div>
            <strong>{orderMoney(lineTotal)}</strong>
          </li>
        );
      })}
    </ul>
  );
}

function OrderDetailContents({ order, busy, runAction }) {
  const [result, setResult] = useState(null);
  const [evidenceError, setEvidenceError] = useState("");
  const [fulfillmentResult, setFulfillmentResult] = useState(null);
  const fulfillment = eligibleActions(order).filter(action => action !== "RETURN");
  const legacy = [order.inventoryAllocationState, order.promotionAllocationState].includes("LEGACY_UNKNOWN");
  const canReturn = order.status === "CANCELLED" && order.inventoryAllocationState === "RETURN_PENDING" &&
    order.canConfirmReturn;
  const recordingReturn = busy?.id === order.id && busy.kind === "return";

  async function changeFulfillment(action) {
    if (busy || !fulfillment.includes(action)) return;
    const codPaymentReceived = requiresCodReceipt(action, order);
    const confirmation = codPaymentReceived
      ? `Confirm receipt of ${orderMoney(order.totalAmount)} for order #${order.id} and complete the order? ${actionDescription(action, order)}`
      : `${actions[action].label} for order #${order.id}? ${actionDescription(action, order)}`;
    if (!window.confirm(confirmation)) return;
    setFulfillmentResult(null);
    await runAction(order.id, "fulfillment",
      () => staffOrderApi.updateOrderStatus(order.id, action, codPaymentReceived),
      setFulfillmentResult,
      response => `Order updated to ${orderStatusLabels[response.order?.status ?? action]}. ` +
        (codPaymentReceived && response.order?.paymentStatus === "PAID" ? "COD payment recorded." : ""),
      "Could not confirm the order update. Review refreshed details before trying again.");
  }

  async function confirmReturn() {
    if (busy || !window.confirm("Have all ordered quantities been physically received and verified resellable? This action does not issue a refund.")) return;
    const note = window.prompt("Enter the physical inspection evidence or reference (10 to 2000 characters):");
    if (note === null) return;
    if (note.trim().length < 10 || note.length > 2000) {
      setEvidenceError("Enter an evidence note of 10 to 2000 characters.");
      return;
    }
    setEvidenceError("");
    setResult(null);
    await runAction(order.id, "return", () => staffOrderApi.confirmReturn(order.id, note), setResult,
      "Return recorded. Handle refunds and reward adjustments manually.",
      "Could not confirm the return.");
  }

  return (
    <div className="nx-order-detail-body">
      <div className="nx-order-detail-overview">
        <OrderFacts entries={[
          ["Fulfillment", <OrderStatus value={order.status} />],
          ["Payment", <OrderStatus value={order.paymentStatus} payment />],
          ["Order total", <strong>{orderMoney(order.totalAmount)}</strong>],
        ]} />
      </div>

      {(legacy || order.reconciliationRequired) && (
        <p className="nx-order-notice" data-tone="warning">
          {legacy ? "Legacy allocation history requires verification in Payment and allocation review."
            : "Manual payment or allocation review required. A recorded receipt alone does not confirm fulfillment."}
        </p>
      )}

      <Section title="Fulfillment actions">
        {fulfillment.length > 0 ? (
          <div className="nx-admin-toolbar">
            {fulfillment.map(action => (
              <button type="button" key={action} className={`nx-admin-button ${action === "CANCELLED"
                ? "nx-orders-secondary" : "nx-admin-button--primary"}`}
                disabled={Boolean(busy)} onClick={() => changeFulfillment(action)}>
                {requiresCodReceipt(action, order) ? "Confirm COD payment and complete" : actions[action].label}
              </button>
            ))}
          </div>
        ) : <p className="nx-order-muted">No fulfillment actions are available for this order.</p>}
        {busy?.kind === "fulfillment" && <p role="status">Updating fulfillment…</p>}
        {fulfillmentResult && (
          <p role={fulfillmentResult.failed ? "alert" : "status"} className="nx-order-notice"
            data-tone={fulfillmentResult.failed ? "error" : "success"}>{fulfillmentResult.message}</p>
        )}
      </Section>

      <div className="nx-order-detail-grid">
        <div>
          <Section title="Ordered items"><OrderItems order={order} /></Section>
          <Section title="Customer and delivery">
            <OrderFacts entries={[
              ["Customer", order.user?.name ?? order.shippingName],
              ["Account email", order.user?.email ?? order.shippingEmail],
              ["Delivery method", deliveryLabel(order.deliveryMethod)],
              ["Recipient", order.shippingName],
              ["Delivery phone", order.shippingPhone],
              ["Address", order.shippingAddress],
              ["Contact method", contactLabel(order.contactMethod)],
              ["Contact", order.contactValue],
            ]} />
            {order.note && <p className="nx-order-note"><strong>Customer note</strong><span>{order.note}</span></p>}
          </Section>
        </div>

        <div>
          <Section title="Payment and totals">
            <OrderFacts entries={[
              ["Method", paymentLabel(order.paymentMethod, order.deliveryMethod)],
              ["Transaction", order.transactionId],
              ["Paid at", orderDate(order.paidAt)],
              ["Subtotal", orderMoney(order.subtotalAmount)],
              ["Discount", orderMoney(order.discountAmount)],
              ["Shipping fee", orderMoney(order.shippingFee)],
              ["Promotion", order.promoCodeSnapshot ?? (order.promoCodeId ? `ID ${order.promoCodeId}` : null)],
              ["Order total", <strong>{orderMoney(order.totalAmount)}</strong>],
            ]} />
          </Section>
          <Section title="Allocation and return">
            <OrderFacts entries={[
              ["Inventory", order.inventoryAllocationState],
              ["Promotion", order.promotionAllocationState],
              ["Cart consumption", order.cartConsumptionState],
              ...(order.reservationExpiresAt ? [["Reservation deadline", orderDate(order.reservationExpiresAt)]] : []),
              ...(order.cancellationReason ? [["Cancellation reason", order.cancellationReason]] : []),
            ]} />
            {canReturn && (
              <button type="button" className="nx-admin-button nx-orders-secondary" disabled={Boolean(busy)} onClick={confirmReturn}>
                {recordingReturn ? "Recording return…" : "Confirm whole resellable return"}
              </button>
            )}
            {evidenceError && <p role="alert" className="nx-order-notice" data-tone="error">{evidenceError}</p>}
            {result && (
              <p role={result.failed ? "alert" : "status"} className="nx-order-notice" data-tone={result.failed ? "error" : "success"}>
                {result.message}
              </p>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

export default function AdminOrderDetail({ id, order, loading, error, busy, runAction, onClose, onRetry }) {
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const saving = busy?.kind === "return" || busy?.kind === "fulfillment";
  useEffect(() => {
    const panel = dialog.current;
    const trigger = document.activeElement;
    const bodyOverflow = document.body.style.overflow;
    panel.showModal();
    closeButton.current.focus();
    document.body.style.overflow = "hidden";
    return () => {
      panel.close();
      document.body.style.overflow = bodyOverflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  return (
    <dialog className="nx-order-dialog" ref={dialog} aria-labelledby="nx-order-title"
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <div className="nx-order-drawer">
        <header className="nx-order-drawer-header">
          <div>
            <h2 id="nx-order-title">Order #{id}</h2>
            {order && <p className="nx-order-muted">Placed {orderDate(order.createdAt)}</p>}
          </div>
          <button ref={closeButton} type="button" className="nx-admin-icon-button nx-orders-secondary"
            aria-label="Close order details" disabled={saving} onClick={onClose}><FiX aria-hidden="true" /></button>
        </header>

        {loading && <p className="nx-order-notice" role="status">{order ? "Refreshing order details…" : "Loading order details…"}</p>}
        {error && (
          <div className="nx-order-notice" data-tone="error">
            <p role="alert">{order ? "Could not refresh order details. Showing the last loaded information." : error}</p>
            <button type="button" className="nx-admin-button nx-orders-secondary" onClick={onRetry}>Retry details</button>
          </div>
        )}
        {order && (
          <OrderDetailContents key={order.id} order={order} busy={busy ?? (loading || error ? { kind: "refresh" } : null)} runAction={runAction} />
        )}
      </div>
    </dialog>
  );
}

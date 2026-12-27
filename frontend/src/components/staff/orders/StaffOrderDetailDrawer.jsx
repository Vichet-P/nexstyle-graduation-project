import { useEffect, useRef, useState } from "react";
import { Package, RefreshCw, X } from "lucide-react";
import { contactLabel, deliveryLabel, orderDate, paymentLabel, purchasedVariantLabel } from "../../../utils/orderPresentation";
import { getOrderItemImage } from "./staffOrders.helpers";
import { actions, actionDescription, eligibleActions, lineTotal, money, requiresCodReceipt } from "./staffOrderPresentation";
import { OrderBadge } from "./OrderBadge";

function Section({ title, children }) {
  return <section className="so-panel so-detail-section"><h3>{title}</h3>{children}</section>;
}

function Facts({ values, totals }) {
  return <dl className={totals ? "so-totals" : "so-facts"}>
    {values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? "Not recorded"}</dd></div>)}
  </dl>;
}

function ProductPhoto({ src }) {
  const [failed, setFailed] = useState(false);
  return <span className="so-photo">
    {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> :
      <Package size={19} role="img" aria-label="Product photo unavailable" />}
  </span>;
}

function Products({ items }) {
  return <Section title="Ordered products">
    {items?.length ? <ul className="so-items">
      {items.map((item, index) => {
        const photo = getOrderItemImage(item);
        return <li key={item.id ?? index}>
          <ProductPhoto key={photo} src={photo} />
          <div>
            <strong>{item.name || item.product?.name || "Product name unavailable"}</strong>
            <p className="so-caption">{purchasedVariantLabel(item) || "Size unavailable"} · Qty {item.quantity ?? "unavailable"}</p>
            <p className="so-caption">Unit price {money(item.price)}</p>
          </div>
          <strong className="so-money">{money(lineTotal(item))}</strong>
        </li>;
      })}
    </ul> : <p className="so-caption">No order lines were returned.</p>}
  </Section>;
}

function Fulfillment({ order, locked, mutate }) {
  const [choice, setChoice] = useState(null);
  const [evidence, setEvidence] = useState("");
  const [error, setError] = useState("");
  const trigger = useRef(null);
  const choices = eligibleActions(order);
  const selected = choices.includes(choice) ? choice : null;

  function cancel() {
    setChoice(null);
    setEvidence("");
    setError("");
    trigger.current?.focus();
  }

  function submit(event) {
    event.preventDefault();
    if (locked || !selected) return;
    if (selected === "RETURN" && (evidence.trim().length < 10 || evidence.length > 2000)) {
      setError("Enter inspection evidence of 10 to 2000 characters.");
      return;
    }
    setChoice(null);
    void mutate(order.id, selected, evidence.trim(), requiresCodReceipt(selected, order));
  }

  return <Section title="Fulfillment actions">
    {locked ? <p className="so-caption">Actions are locked until the order has been refreshed.</p>
      : !choices.length ? <p className="so-caption">No fulfillment actions are available for this order.</p>
      : <>
        <div className="so-actions">
          {choices.map(action => <button type="button" key={action} className={`nxs-action ${action === "CANCELLED" ? "so-danger" : "so-primary"}`}
            aria-expanded={selected === action} onClick={event => {
              trigger.current = event.currentTarget;
              setChoice(action); setEvidence(""); setError("");
            }}>{actions[action].label}</button>)}
        </div>
        {selected && <form className="so-confirm" onSubmit={submit} aria-label={`Confirm ${actions[selected].label.toLowerCase()}`}>
          <p>{actionDescription(selected, order)}</p>
          {selected === "RETURN" && <label>Inspection evidence
            <textarea value={evidence} onChange={event => { setEvidence(event.target.value); setError(""); }}
              maxLength={2000} rows={3} aria-invalid={Boolean(error)} aria-describedby={error ? "so-evidence-error" : undefined} />
          </label>}
          {error && <p id="so-evidence-error" role="alert">{error}</p>}
          <div className="so-actions">
            <button type="button" className="nxs-action" onClick={cancel}>Back</button>
            <button type="submit" className={`nxs-action ${selected === "CANCELLED" ? "so-danger" : "so-primary"}`}>
              {selected === "RETURN" ? "Record return" : requiresCodReceipt(selected, order)
                ? "Confirm payment and complete" : "Confirm change"}
            </button>
          </div>
        </form>}
      </>}
  </Section>;
}

function Details({ order, locked, mutate }) {
  return <div className="so-detail-stack">
    <Section title="Order summary">
      <Facts values={[
        ["Created", orderDate(order.createdAt)],
        ["Fulfillment", <OrderBadge value={order.status} />],
        ["Payment", <OrderBadge value={order.paymentStatus} payment />],
        ["Inventory allocation", order.inventoryAllocationState],
        ["Promotion allocation", order.promotionAllocationState],
        ...(order.reservationExpiresAt ? [["Reservation deadline", orderDate(order.reservationExpiresAt)]] : []),
        ...(order.cancellationReason ? [["Cancellation reason", order.cancellationReason]] : []),
      ]} />
      {order.reconciliationRequired && <p className="so-warning">This order needs administrator review of its payment or allocation history.</p>}
    </Section>

    <Fulfillment order={order} locked={locked} mutate={mutate} />
    <Products items={order.orderItems} />

    <div className="so-detail-columns">
      <Section title="Customer and delivery">
        <Facts values={[
          ["Recipient", order.shippingName],
          ["Recipient phone", order.shippingPhone],
          ["Account email", order.user?.email],
          ["Delivery method", deliveryLabel(order.deliveryMethod)],
          ...(order.deliveryMethod === "DELIVERY" || order.shippingAddress && order.deliveryMethod !== "PICKUP"
            ? [["Delivery address", order.shippingAddress]] : []),
          ["Contact preference", contactLabel(order.contactMethod)],
          ["Contact value", order.contactValue],
          ["Customer note", order.note || "No customer note"],
        ]} />
      </Section>
      <Section title="Payment summary">
        <Facts values={[
          ["Method", paymentLabel(order.paymentMethod, order.deliveryMethod)],
          ["Status", <OrderBadge value={order.paymentStatus} payment />],
          ...(order.transactionId ? [["Transaction reference", order.transactionId]] : []),
          ...(order.paidAt ? [["Paid at", orderDate(order.paidAt)]] : []),
        ]} />
        <Facts totals values={[
          ["Subtotal", money(order.subtotalAmount)],
          ["Discount", money(order.discountAmount)],
          ["Delivery fee", money(order.shippingFee)],
          ...(order.promoCodeSnapshot ? [["Promotion", order.promoCodeSnapshot]] : []),
          ["Final total", money(order.totalAmount)],
        ]} />
      </Section>
    </div>
  </div>;
}

const stateMessages = {
  loading: "Loading order details…", forbidden: "You do not have access to this order.",
  missing: "This order could not be found.", error: "Order details could not load.",
};

export default function StaffOrderDetailDrawer({ id, detail, pending, result, close, restoreFocus, refresh, mutate }) {
  const drawer = useRef(null);
  useEffect(() => {
    const panel = drawer.current;
    panel.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      panel.close();
      document.body.style.overflow = overflow;
      queueMicrotask(() => {
        if (!document.querySelector(".so-drawer[open]")) restoreFocus();
      });
    };
  }, [restoreFocus]);
  const failed = ["missing", "error", "stale", "forbidden"].includes(detail.state);
  const feedback = result && detail.state !== "forbidden" ? result : null;

  return <dialog ref={drawer} className="so-drawer" aria-labelledby="so-order-title"
    onCancel={event => { event.preventDefault(); if (!pending) close(); }}
    onClick={event => { if (event.target === event.currentTarget && !pending) close(); }}>
    <div className="so-drawer-inner">
      <header className="so-drawer-heading">
        <h2 id="so-order-title">Order #{id}</h2>
        <button type="button" className="nxs-icon" onClick={close} autoFocus disabled={Boolean(pending)}
          aria-label="Close order details"><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="so-drawer-body">
        {pending && <p className="so-state" role="status">Submitting order change…</p>}
        {feedback && <p className={`so-notice so-notice--${feedback.type}`} role={feedback.type === "success" ? "status" : "alert"}>{feedback.text}</p>}
        {detail.state === "stale" && <p className="so-warning" role="status">Order details could not refresh. Showing the last loaded details.</p>}
        {stateMessages[detail.state] && <p className="so-state" role={detail.state === "loading" ? "status" : "alert"}>{stateMessages[detail.state]}</p>}
        {failed && <button type="button" className="nxs-action" onClick={refresh} disabled={Boolean(pending)}>
          <RefreshCw size={16} aria-hidden="true" />Refresh order
        </button>}
        {detail.data && <Details order={detail.data} locked={Boolean(pending) || detail.state !== "ready"} mutate={mutate} />}
      </div>
    </div>
  </dialog>;
}

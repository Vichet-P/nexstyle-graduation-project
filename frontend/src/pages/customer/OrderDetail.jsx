import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FiArrowLeft, FiArrowRight } from "react-icons/fi";
import AccountLayout from "../../components/account/AccountLayout";
import { OrderFeedback, OrderImage, OrderLoading, OrderStatus } from "../../components/order/OrderPresentation";
import { paymentApi } from "../../api/paymentApi";
import { orderApi } from "../../api/orderApi";
import { getProductImage } from "../../utils/getProductImage";
import { orderDate, orderMoney, deliveryLabel, paymentLabel, contactLabel, purchasedVariantLabel } from "../../utils/orderPresentation";

const errorMessage = (error, fallback) => error.response?.data?.message || error.message || fallback;
const loadFailure = error => ({
  status: error.response?.status,
  title: error.response?.status === 404 ? "Order not found" : [401, 403].includes(error.response?.status) ? "Order access unavailable" : "Order details could not load",
  message: errorMessage(error, "Please try again in a moment."),
});
async function readOrder(id) {
  const data = await orderApi.getOrderById(id);
  const order = data.order || data;
  if (!order?.id || Number(order.id) !== Number(id)) throw new Error("The order details could not be confirmed. Please try again.");
  return order;
}

function OrderDetailsContent({ id }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const actionLock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    let ignore = false;
    readOrder(id).then(result => {
      if (!ignore) { setOrder(result); setLoadError(null); setNeedsRefresh(false); }
    }).catch(error => { if (!ignore) setLoadError(loadFailure(error)); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [id, attempt]);

  useEffect(() => {
    if (!order?.reservationExpiresAt || order.status !== "PENDING") return;
    const timer = setInterval(() => setClockNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [order?.reservationExpiresAt, order?.status]);

  const deadline = order?.reservationExpiresAt ? new Date(order.reservationExpiresAt).getTime() : NaN;
  const canCancel = order?.status === "PENDING" && !order.reconciliationRequired && !order.receiptRecorded;
  const canRetryPayment = order?.status === "PENDING" && Boolean(order.canRetryPayment) && deadline > clockNow;

  const refreshOrder = async () => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy("refresh");
    try {
      const latest = await readOrder(id);
      if (mounted.current) { setOrder(latest); setNeedsRefresh(false); setFeedback(null); }
    } catch (error) {
      if (mounted.current) {
        if ([401, 403, 404].includes(error.response?.status)) { setOrder(null); setLoadError(loadFailure(error)); }
        else setFeedback({ error: true, message: errorMessage(error, "Order details could not refresh. Please try again.") });
      }
    } finally { actionLock.current = false; if (mounted.current) setBusy(""); }
  };

  const handleCancel = async () => {
    if (!canCancel || actionLock.current || needsRefresh) return;
    actionLock.current = true;
    if (!window.confirm(`Are you sure you want to cancel order #${order.id}?`)) { actionLock.current = false; return; }
    setBusy("cancel");
    setFeedback(null);
    try {
      const data = await orderApi.cancelOrder(order.id);
      if (!mounted.current) return;
      const update = data.order || data;
      const confirmed = Number(update.id) === Number(order.id) && update.status === "CANCELLED";
      if (confirmed) setOrder(current => ({ ...current, ...update }));
      // Cancellation returns a partial order. Reload lifecycle/payment fields without retrying the write.
      try {
        const latest = await readOrder(id);
        if (mounted.current) {
          setOrder(latest);
          setFeedback({ error: latest.status !== "CANCELLED", message: latest.status === "CANCELLED" ? "Your order has been cancelled." : "The order status has changed. Please review the latest details." });
        }
      } catch (error) {
        if (mounted.current) {
          if ([401, 403, 404].includes(error.response?.status)) { setOrder(null); setLoadError(loadFailure(error)); }
          else {
            setNeedsRefresh(true);
            setFeedback({ error: true, message: confirmed ? "Your order was cancelled, but the latest details could not refresh. Refresh the order to check them." : "The cancellation could not be confirmed. Refresh the order before trying again." });
          }
        }
      }
    } catch (error) {
      if (mounted.current) {
        setNeedsRefresh(!error.response);
        setFeedback({ error: true, message: error.response ? errorMessage(error, "Your order could not be cancelled.") : "The request could not be confirmed. Refresh order details before trying again." });
      }
    } finally { actionLock.current = false; if (mounted.current) setBusy(""); }
  };

  const handleRetryPayment = async () => {
    if (!canRetryPayment || actionLock.current || needsRefresh) return;
    actionLock.current = true;
    setBusy("pay");
    setFeedback(null);
    let redirecting = false;
    try {
      const data = await paymentApi.createVnpayPayment(order.id);
      if (!mounted.current) return;
      if (typeof data.paymentUrl !== "string" || !data.paymentUrl) throw new Error("The payment link could not be opened. Please try again.");
      window.location.assign(data.paymentUrl);
      redirecting = true;
    } catch (error) {
      if (mounted.current) setFeedback({ error: true, message: errorMessage(error, "Could not start payment. Please try again.") });
    } finally {
      if (!redirecting) { actionLock.current = false; if (mounted.current) setBusy(""); }
    }
  };

  if (loading) return <OrderLoading detail />;
  if (loadError || !order) return <OrderFeedback title={loadError?.title || "Order not found"} error
    action={<div className="sf-order-feedback-actions">
      {![401, 403, 404].includes(loadError?.status) && <button type="button" className="sf-button sf-button--secondary" onClick={() => { setLoading(true); setAttempt(value => value + 1); }}>Try again</button>}
      <Link to="/my-orders" className="sf-text-link">Back to orders</Link>
    </div>}>
    {loadError?.status === 404 ? "This order is unavailable or does not belong to your account." : loadError?.message || "Check your order history for available orders."}
  </OrderFeedback>;

  const items = Array.isArray(order.items) ? order.items : [];
  const remainingSeconds = Math.max(0, Math.ceil((deadline - clockNow) / 1000));
  return (
    <section className="sf-order-detail" aria-labelledby="order-heading">
      <Link to="/my-orders" className="sf-text-link sf-order-back"><FiArrowLeft aria-hidden="true" />Back to orders</Link>
      <header className="sf-orders-heading">
        <h2 id="order-heading">Order #{order.id}</h2>
        <p>Placed on {orderDate(order.createdAt)}</p>
      </header>
      <div className="sf-order-statuses sf-order-detail-statuses"><OrderStatus status={order.status} /><OrderStatus status={order.paymentStatus} payment /></div>

      {(order.reservationExpiresAt || order.reconciliationRequired || order.cancellationReason === "RESERVATION_EXPIRED") && <div className="sf-order-notice">
        {order.reservationExpiresAt && <p><strong>Reservation deadline</strong> {orderDate(order.reservationExpiresAt)}
          {order.status === "PENDING" && order.paymentStatus !== "PAID" && !order.receiptRecorded && Number.isFinite(deadline) && <span className="sf-order-deadline">{deadline > clockNow ? `${Math.floor(remainingSeconds / 60)}m ${String(remainingSeconds % 60).padStart(2, "0")}s remaining` : "The deadline has passed. Payment retry is unavailable."}</span>}
        </p>}
        {order.cancellationReason === "RESERVATION_EXPIRED" && <p>This reservation expired. You can create a new order if you still want these items.</p>}
        {order.reconciliationRequired && <p>This order needs manual review. <Link to="/support">Contact support</Link> before paying again.</p>}
      </div>}

      <div className="sf-order-detail-grid">
        <div className="sf-order-detail-main">
          <section className="sf-order-section" aria-labelledby="order-items-heading">
            <h3 id="order-items-heading">Ordered items</h3>
            {items.length ? <ul className="sf-order-items">{items.map(item => <li key={item.id || `${item.productId}-${item.size}`} className="sf-order-item">
              {item.productId ? <Link to={`/products/${item.productId}`} aria-label={`View ${item.name || "product"}`}><OrderImage src={item.image || getProductImage(item.product)} name={item.name} /></Link> : <OrderImage src={item.image} name={item.name} />}
              <div className="sf-order-item-copy">
                <h4>{item.productId ? <Link to={`/products/${item.productId}`}>{item.name || "Product details unavailable"}</Link> : item.name || "Product details unavailable"}</h4>
                <p>{purchasedVariantLabel(item) || "Size not recorded"}<span>Quantity: {item.quantity ?? "Not recorded"}</span></p>
                <p className="sf-order-unit-price">Unit price: {orderMoney(item.price)}</p>
              </div>
              <div className="sf-order-line-total"><span>Line total</span><strong>{orderMoney(item.lineTotal)}</strong></div>
            </li>)}</ul> : <p className="sf-order-muted">Item details are not available for this order.</p>}
          </section>
          <div className="sf-order-information">
            <section className="sf-order-section" aria-labelledby="order-delivery-heading">
              <h3 id="order-delivery-heading">Delivery details</h3>
              <dl className="sf-order-data"><div><dt>Method</dt><dd>{deliveryLabel(order.deliveryMethod)}</dd></div>
                <div><dt>Recipient</dt><dd>{order.shippingName || "Not recorded"}</dd></div>
                <div><dt>Phone</dt><dd>{order.shippingPhone || "Not recorded"}</dd></div>
                {order.deliveryMethod !== "PICKUP" && <div><dt>Saved delivery address</dt><dd>{order.shippingAddress || "Not recorded"}</dd></div>}
              </dl>
            </section>
            <section className="sf-order-section" aria-labelledby="order-contact-heading">
              <h3 id="order-contact-heading">Contact & notes</h3>
              <dl className="sf-order-data"><div><dt>Preferred contact</dt><dd>{contactLabel(order.contactMethod)}</dd></div>
                <div><dt>Contact details</dt><dd>{order.contactValue || "Not recorded"}</dd></div>
                {order.note && <div><dt>Order note</dt><dd>{order.note}</dd></div>}
              </dl>
            </section>
          </div>
        </div>
        <aside className="sf-order-summary" aria-label="Order payment and totals">
          <section><h3>Payment</h3><dl className="sf-order-data">
            <div><dt>Method</dt><dd>{paymentLabel(order.paymentMethod, order.deliveryMethod)}</dd></div>
            <div><dt>Status</dt><dd><OrderStatus status={order.paymentStatus} payment /></dd></div>
            {order.transactionId && <div><dt>Transaction reference</dt><dd>{order.transactionId}</dd></div>}
            {order.paidAt && <div><dt>Paid at</dt><dd>{orderDate(order.paidAt)}</dd></div>}
          </dl></section>
          <section><h3>Order total</h3><dl className="sf-order-totals">
            <div><dt>Subtotal</dt><dd>{orderMoney(order.subtotalAmount)}</dd></div>
            <div><dt>{order.deliveryMethod === "PICKUP" ? "Pickup fee" : "Shipping"}</dt><dd>{orderMoney(order.shippingFee)}</dd></div>
            {order.promoCodeSnapshot && <div className="sf-order-promo"><dt>Promotion</dt><dd>{order.promoCodeSnapshot}</dd></div>}
            {Number(order.discountAmount) > 0 && <div><dt>Discount</dt><dd>−{orderMoney(order.discountAmount)}</dd></div>}
            <div className="sf-order-grand-total"><dt>Total</dt><dd>{orderMoney(order.totalAmount)}</dd></div>
          </dl>
          {!order.promoCodeSnapshot && <p className="sf-order-muted">No promotion recorded.</p>}
          </section>
          <Link to="/products" className="sf-button">Continue shopping<FiArrowRight aria-hidden="true" /></Link>
        </aside>
      </div>
      <section className="sf-order-actions" aria-label="Order actions" aria-busy={Boolean(busy)}>
        <p>Cancelled or expired orders do not automatically return items to your bag.</p>
        <div>
          {canRetryPayment && <button type="button" className="sf-button" disabled={Boolean(busy) || needsRefresh} onClick={handleRetryPayment}>{busy === "pay" ? "Opening payment…" : "Retry VNPay payment"}</button>}
          {canCancel && <button type="button" className="sf-button sf-button--secondary" disabled={Boolean(busy) || needsRefresh} onClick={handleCancel}>{busy === "cancel" ? "Cancelling…" : "Cancel order"}</button>}
          <Link to="/support" className="sf-text-link">Contact support</Link>
        </div>
        {feedback && <p className={`sf-order-action-feedback${feedback.error ? " is-error" : ""}`} role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
        {needsRefresh && <button type="button" className="sf-text-link" disabled={Boolean(busy)} onClick={refreshOrder}>{busy === "refresh" ? "Refreshing…" : "Refresh order details"}</button>}
      </section>
    </section>
  );
}

export default function OrderDetail() {
  const { id } = useParams();
  return <AccountLayout section={`Order #${id}`} parent={{ label: "My Orders", to: "/my-orders" }}>
    <OrderDetailsContent key={id} id={id} />
  </AccountLayout>;
}

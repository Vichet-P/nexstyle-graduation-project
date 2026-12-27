import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight } from "react-icons/fi";
import AccountLayout from "../../components/account/AccountLayout";
import { OrderFeedback, OrderLoading, OrderStatus } from "../../components/order/OrderPresentation";
import { orderApi } from "../../api/orderApi";
import { ORDER_STATUSES, orderStatusLabels, orderDate, orderMoney, deliveryLabel, paymentLabel, lineCountLabel, orderVariantSummary } from "../../utils/orderPresentation";

export default function MyOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("ALL");

  useEffect(() => {
    let ignore = false;
    orderApi.getMyOrders().then(data => {
      if (ignore) return;
      if (!Array.isArray(data.orders)) throw new Error("Invalid order history response");
      setOrders(data.orders);
      setError("");
    }).catch(error => {
      if (!ignore) setError(error.response?.data?.message || "Your order history could not be loaded. Please try again.");
    }).finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [attempt]);

  const retry = () => { setLoading(true); setError(""); setAttempt(value => value + 1); };
  // The existing endpoint returns the complete history, newest first, without pagination.
  const visibleOrders = status === "ALL" ? orders : orders.filter(order => order.status === status);

  return (
    <AccountLayout section="My Orders">
      <section className="sf-orders" aria-labelledby="orders-heading">
        <header className="sf-orders-heading">
          <h2 id="orders-heading">My Orders</h2>
          <p>Follow your orders and revisit the details of each purchase.</p>
        </header>
        {loading ? <OrderLoading /> : <>
          {error && <OrderFeedback title="Orders could not load" error action={<button type="button" className="sf-button sf-button--secondary" onClick={retry}>Try again</button>}>
            {error}{orders.length > 0 ? " Previously loaded orders are shown below." : ""}
          </OrderFeedback>}
          {(orders.length > 0 || !error) && <div className="sf-orders-toolbar">
            <p role="status" aria-live="polite" aria-atomic="true">{error ? "Last loaded: " : ""}{status === "ALL" ? `${orders.length} ${orders.length === 1 ? "order" : "orders"}` : `${visibleOrders.length} of ${orders.length} orders`}<span>Newest first</span></p>
            {orders.length > 0 && <div className="sf-orders-filter"><label htmlFor="order-status">Fulfillment</label>
              <select id="order-status" className="sf-form-control" value={status} onChange={event => setStatus(event.target.value)}>
                <option value="ALL">All orders</option>
                {ORDER_STATUSES.map(value => <option key={value} value={value}>{orderStatusLabels[value]}</option>)}
              </select>
            </div>}
          </div>}
          {!error && orders.length === 0 ? <OrderFeedback title="No orders yet" action={<Link to="/products" className="sf-button">Continue shopping<FiArrowRight aria-hidden="true" /></Link>}>
            Your purchases will appear here when you place your first order.
          </OrderFeedback> : orders.length > 0 && !visibleOrders.length ? <OrderFeedback title="No matching orders" action={<button type="button" className="sf-button sf-button--secondary" onClick={() => setStatus("ALL")}>Show all orders</button>}>
            You do not have any {orderStatusLabels[status]?.toLowerCase()} orders.
          </OrderFeedback> : <div className="sf-orders-list">
            {visibleOrders.map(order => <article key={order.id} className="sf-order-card" aria-labelledby={`order-${order.id}`}>
              <div className="sf-order-card-top">
                <div><h3 id={`order-${order.id}`}>Order #{order.id}</h3><p className="sf-order-date">Placed on {orderDate(order.createdAt)}</p></div>
                <div className="sf-order-card-total"><span>{lineCountLabel(order.itemsCount)}</span>
                  {order.orderItems?.length > 0 && <span className="sf-order-variants">{orderVariantSummary(order.orderItems)}</span>}<strong>{orderMoney(order.totalAmount)}</strong></div>
              </div>
              <div className="sf-order-statuses"><OrderStatus status={order.status} /><OrderStatus status={order.paymentStatus} payment /></div>
              <div className="sf-order-card-bottom">
                <dl className="sf-order-card-meta"><div><dt>Delivery</dt><dd>{deliveryLabel(order.deliveryMethod)}</dd></div><div><dt>Payment method</dt><dd>{paymentLabel(order.paymentMethod, order.deliveryMethod)}</dd></div></dl>
                <Link to={`/orders/${order.id}`} className="sf-text-link" aria-label={`View details for order #${order.id}`}>View details<FiArrowRight aria-hidden="true" /></Link>
              </div>
            </article>)}
          </div>}
        </>}
      </section>
    </AccountLayout>
  );
}

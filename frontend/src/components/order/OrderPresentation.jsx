import { useState } from "react";
import { FiImage, FiPackage } from "react-icons/fi";
import { orderStatusLabels, paymentStatusLabels } from "../../utils/orderPresentation";

export function OrderStatus({ status, payment = false }) {
  const label = (payment ? paymentStatusLabels : orderStatusLabels)[status] || status || "Not recorded";
  const tone = (payment ? { PAID: "success", FAILED: "warning", PENDING: "pending" } :
    { PENDING: "pending", PREPARING: "progress", SHIPPED: "progress", COMPLETED: "success", CANCELLED: "muted" })[status] || "muted";
  return <span className={`sf-order-status sf-order-status--${tone}`}><span>{payment ? "Payment" : "Fulfillment"}:</span> {label}</span>;
}

export function OrderImage({ src, name }) {
  const [failed, setFailed] = useState(null);
  return <span className="sf-order-image">{src && src !== failed ?
    <img src={src} alt={name || "Ordered product"} loading="lazy" onError={() => setFailed(src)} /> :
    <span className="sf-order-image-fallback"><FiImage aria-hidden="true" /><span>No image</span></span>}</span>;
}

export function OrderFeedback({ title, children, error = false, action }) {
  return <div className={`sf-order-feedback${error ? " sf-order-feedback--error" : ""}`}>
    <FiPackage aria-hidden="true" />
    <div role={error ? "alert" : undefined}><h3>{title}</h3>{children && <p>{children}</p>}</div>
    {action}
  </div>;
}

export function OrderLoading({ detail = false }) {
  return <div className="sf-order-loading" role="status">
    <p>{detail ? "Loading order details…" : "Loading your orders…"}</p>
    <div aria-hidden="true">{Array.from({ length: detail ? 2 : 3 }, (_, index) => <span key={index} />)}</div>
  </div>;
}

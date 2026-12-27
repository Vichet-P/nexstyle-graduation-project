import {
  getPaymentClass,
  getStatusClass,
} from "./staffOrders.helpers";

export function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-black ring-1 ${getStatusClass(
        status,
      )}`}
    >
      {status || "UNKNOWN"}
    </span>
  );
}

export function PaymentBadge({ status }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-black ring-1 ${getPaymentClass(
        status,
      )}`}
    >
      {status || "PENDING"}
    </span>
  );
}

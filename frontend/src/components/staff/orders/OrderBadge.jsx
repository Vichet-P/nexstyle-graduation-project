import { getPaymentClass, getStatusClass } from "./staffOrders.helpers";
import { orderStatusLabels, paymentStatusLabels } from "../../../utils/orderPresentation";

export function OrderBadge({ value, payment }) {
  const label = (payment ? paymentStatusLabels : orderStatusLabels)[value] ?? "Not recorded";
  const style = payment ? getPaymentClass(value) : getStatusClass(value);
  return <span className={`so-badge ${style}`}>{label}</span>;
}

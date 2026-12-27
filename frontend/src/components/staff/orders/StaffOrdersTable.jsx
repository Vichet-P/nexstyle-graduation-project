import { ChevronLeft, ChevronRight } from "lucide-react";
import { deliveryLabel, orderDate, paymentLabel, lineCountLabel, orderVariantSummary } from "../../../utils/orderPresentation";
import { getCustomerName } from "./staffOrders.helpers";
import { count, money } from "./staffOrderPresentation";
import { OrderBadge } from "./OrderBadge";

export default function StaffOrdersTable({ orders, pagination, onPageChange, onOpenOrderDetail }) {
  const { total, page, pages } = pagination ?? {};
  return <>
    <div className="so-table-scroll" role="region" tabIndex={0} aria-label="Staff order list">
      <table>
        <thead><tr>{["Order / customer", "Date", "Delivery", "Fulfillment", "Payment", "Total"].map(label =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{orders.map(order => <tr key={order.id}>
          <th scope="row">
            <button type="button" className="so-order-link" onClick={event => onOpenOrderDetail(order.id, event.currentTarget)}
              aria-label={`View order ${order.id}`}>#{order.id}</button>
            <strong>{getCustomerName(order)}</strong>
            <small>{lineCountLabel(order._count?.orderItems)}</small>
            {order.orderItems?.length > 0 && <small>{orderVariantSummary(order.orderItems)}</small>}
          </th>
          <td>{orderDate(order.createdAt)}</td>
          <td>{deliveryLabel(order.deliveryMethod)}</td>
          <td><OrderBadge value={order.status} /></td>
          <td><OrderBadge value={order.paymentStatus} payment /><small>{paymentLabel(order.paymentMethod, order.deliveryMethod)}</small></td>
          <td className="so-money">{money(order.totalAmount)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <footer className="so-pagination">
      <p>{count(orders.length)} on this page · {count(total)} matching orders</p>
      {pages > 1 && <nav aria-label="Order pages">
        <button className="nxs-icon" type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"><ChevronLeft size={18} aria-hidden="true" /></button>
        <span>Page {page} of {pages}</span>
        <button className="nxs-icon" type="button" disabled={page >= pages} onClick={() => onPageChange(page + 1)}
          aria-label="Next page"><ChevronRight size={18} aria-hidden="true" /></button>
      </nav>}
    </footer>
  </>;
}

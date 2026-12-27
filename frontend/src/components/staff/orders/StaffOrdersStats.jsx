import { orderStatusLabels } from "../../../utils/orderPresentation";
import { getStatusCount, statusOptions } from "./staffOrders.helpers";
import { count } from "./staffOrderPresentation";

export default function StaffOrdersStats({ counts, status, onChange }) {
  return <section aria-label="Fulfillment status filter">
    <p className="so-caption">Status counts cover all matching search results, across pages.</p>
    <div className="so-stats">
      {statusOptions.map(key => <button type="button" key={key} className="so-stat" aria-pressed={status === key}
        onClick={() => onChange(key)}>
        <span>{orderStatusLabels[key] ?? "All orders"}</span>
        <strong>{count(getStatusCount(key, counts ?? {}))}</strong>
      </button>)}
    </div>
  </section>;
}

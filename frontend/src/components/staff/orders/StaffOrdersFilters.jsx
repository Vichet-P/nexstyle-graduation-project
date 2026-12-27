import { Search } from "lucide-react";

export default function StaffOrdersFilters({ appliedSearch, apply }) {
  return <form className="so-filter" onSubmit={event => {
    event.preventDefault();
    apply(String(new FormData(event.currentTarget).get("search") ?? "").trim());
  }}>
    <label>Search orders
      <input name="search" type="search" defaultValue={appliedSearch} placeholder="Order ID or customer" />
    </label>
    <button type="submit" className="nxs-action so-primary"><Search size={16} aria-hidden="true" />Search</button>
    {appliedSearch && <button type="button" className="nxs-action" onClick={() => apply("")}>Clear search</button>}
  </form>;
}

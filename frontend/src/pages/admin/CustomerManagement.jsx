import { useEffect, useRef, useState } from "react";
import { FiRefreshCcw, FiSearch, FiUser } from "react-icons/fi";
import { userApi } from "../../api/userApi";
import { orderDate, orderMoney } from "../../utils/orderPresentation";
import "./customer-management.css";

const initialDirectory = { rows: null, revision: -1, failed: false };

function countLabel(value, singular, plural = `${singular}s`) {
  if (!Number.isInteger(value) || value < 0) return "Not recorded";
  return `${value} ${value === 1 ? singular : plural}`;
}

function CustomerAvatar({ src, name }) {
  const [failed, setFailed] = useState(false);
  const initials = name?.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
  return (
    <span className="nx-customer-avatar" aria-hidden="true">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> :
        initials || <FiUser />}
    </span>
  );
}

function CustomerRow({ customer, updating, locked, onStatusChange }) {
  const { id, name, email, avatar, isActive } = customer;
  const label = isActive ? "Disable" : "Enable";
  const customerName = name?.trim() || "Unnamed customer";

  return (
    <tr>
      <th scope="row">
        <div className="nx-customer-identity">
          <CustomerAvatar key={avatar} src={avatar} name={name} />
          <div>
            <strong>{customerName}</strong>
            <p className="nx-customer-email">{email || "Email not recorded"}</p>
            <p className="nx-customer-muted">ID {id}</p>
          </div>
        </div>
      </th>
      <td>
        <span className={`nx-admin-status${isActive === true ? " nx-admin-status--success" : isActive === false ? " nx-admin-status--warning" : ""}`}>
          {isActive === true ? "Active" : isActive === false ? "Disabled" : "Unknown"}
        </span>
      </td>
      <td>{Number.isInteger(customer.orderCount) ? customer.orderCount : "Not recorded"}</td>
      <td className="nx-customer-paid">{orderMoney(customer.totalSpent)}</td>
      <td>{Number.isInteger(customer.points) ? customer.points : "Not recorded"}</td>
      <td className="nx-customer-activity">
        <p>{countLabel(customer.reviewCount, "review")}</p>
        <p>{countLabel(customer.wishlistCount, "wishlist entry", "wishlist entries")}</p>
        <p>{countLabel(customer.supportCount, "support message")}</p>
      </td>
      <td>{orderDate(customer.createdAt)}</td>
      <td>
        {typeof isActive === "boolean" && (
          <button type="button" disabled={locked} onClick={() => onStatusChange(customer)}
            className={`nx-admin-button nx-customers-secondary${isActive ? " nx-customer-disable" : ""}`}
            aria-label={updating ? `Updating ${customerName}` : `${label} ${customerName}`}>
            {updating ? "Updating…" : label}
          </button>
        )}
      </td>
    </tr>
  );
}

export default function CustomerManagement() {
  const [directory, setDirectory] = useState(initialDirectory);
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const mutationLock = useRef(false);

  useEffect(() => {
    let ignore = false;
    userApi.getCustomers().then((response) => {
      if (ignore) return;
      if (!response?.success || !Array.isArray(response.customers)) throw new Error("Invalid customer directory response");
      setDirectory({ rows: response.customers, revision, failed: false });
    }).catch(() => {
      if (!ignore) setDirectory((previous) => ({ ...previous, revision, failed: true }));
    });
    return () => { ignore = true; };
  }, [revision]);

  const customers = directory.rows;
  const loading = directory.revision !== revision;
  const keyword = search.trim().toLowerCase();
  const filtered = Boolean(keyword || status);
  const visible = customers?.filter((customer) => {
    if (status && customer.isActive !== (status === "active")) return false;
    return !keyword || [customer.id, customer.name, customer.email, customer.phone, customer.address]
      .some((value) => String(value ?? "").toLowerCase().includes(keyword));
  }) ?? [];

  function refresh() {
    setRevision((value) => value + 1);
  }

  function clearFilters() {
    setSearch("");
    setStatus("");
  }

  async function changeStatus(customer) {
    if (mutationLock.current || loading) return;
    const isActive = !customer.isActive;
    const label = isActive ? "enable" : "disable";
    const name = customer.name?.trim() || `Customer #${customer.id}`;
    mutationLock.current = true;
    setUpdatingId(customer.id);
    setFeedback(null);
    try {
      const response = await userApi.updateCustomerStatus(customer.id, isActive);
      if (!response?.success || response.customer?.id !== customer.id || response.customer.isActive !== isActive) {
        throw new Error("Unconfirmed customer status");
      }
      // The mutation returns account fields only. Keep the statistics until the directory refreshes.
      setDirectory((previous) => ({
        ...previous,
        rows: previous.rows.map((row) => row.id === customer.id ? { ...row, isActive } : row),
      }));
      setFeedback({ message: `${name} was ${isActive ? "enabled" : "disabled"}.` });
      refresh();
    } catch (error) {
      const httpStatus = error.response?.status;
      const message = httpStatus === 404 ? "Customer not found. Refresh the directory before trying again."
        : httpStatus === 403 ? "You do not have permission to change customer status."
        : `Could not confirm the request to ${label} ${name}. Refresh before trying again.`;
      setFeedback({ failed: true, message });
    } finally {
      mutationLock.current = false;
      setUpdatingId(null);
    }
  }

  return (
    <div className="nx-admin-customers">
      <header className="nx-customers-header">
        <div>
          <h1 className="nx-admin-page-title">Customers</h1>
          <p>Review customer accounts, order activity and reward balances.</p>
        </div>
        <button type="button" className="nx-admin-button nx-customers-secondary"
          disabled={loading || updatingId !== null} onClick={refresh}>
          <FiRefreshCcw aria-hidden="true" /> Refresh
        </button>
      </header>

      <section className="nx-admin-panel nx-customers-panel" aria-labelledby="nx-customers-directory">
        <div className="nx-customers-controls">
          <div className="nx-customers-header">
            <div>
              <h2 id="nx-customers-directory" className="nx-admin-section-title">Customer directory</h2>
              {customers && (
                <p className="nx-customer-muted" aria-live="polite">
                  {filtered ? `${visible.length} of ` : ""}{countLabel(customers.length, "customer")} · Newest first
                </p>
              )}
            </div>
            {filtered && (
              <button type="button" className="nx-admin-button nx-customers-secondary" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
          <div className="nx-customers-filter-grid">
            <div className="nx-customer-field">
              <label htmlFor="nx-customer-search">Search customers</label>
              <div className="nx-customer-search">
                <FiSearch aria-hidden="true" />
                <input id="nx-customer-search" className="nx-admin-control" type="search"
                  placeholder="Name, email, phone, address or ID" value={search}
                  onChange={(event) => setSearch(event.target.value)} />
              </div>
            </div>
            <div className="nx-customer-field">
              <label htmlFor="nx-customer-status">Account status</label>
              <select id="nx-customer-status" className="nx-admin-control" value={status}
                onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Disabled</option>
              </select>
            </div>
          </div>
        </div>

        {feedback && (
          <p className="nx-customer-notice" role={feedback.failed ? "alert" : "status"}
            data-tone={feedback.failed ? "error" : "success"}>{feedback.message}</p>
        )}
        {loading && (
          <p className="nx-customer-notice" role="status">{customers ? "Refreshing customers…" : "Loading customers…"}</p>
        )}
        {!loading && directory.failed && (
          <div className="nx-customer-notice" data-tone="error">
            <p role="alert">{customers ? "Could not refresh customers. Showing the last available directory." : "Could not load customers."}</p>
            <button type="button" className="nx-admin-button nx-customers-secondary" onClick={refresh}>Retry</button>
          </div>
        )}
        {visible.length > 0 && (
          <>
            <p className="nx-customer-scroll-hint">Scroll the table to see all columns and actions.</p>
            <div className="nx-admin-table-scroll nx-customer-scroll" role="region" aria-label="Customer table" tabIndex={0}>
              <table className="nx-admin-table">
                <thead><tr>
                  {["Customer", "Status", "Orders", "Paid order total", "Reward points", "Activity", "Registered", "Actions"].map((column) => (
                    <th key={column} scope="col">{column}</th>
                  ))}
                </tr></thead>
                <tbody>{visible.map((customer) => (
                  <CustomerRow key={customer.id} customer={customer} updating={updatingId === customer.id}
                    locked={loading || updatingId !== null} onStatusChange={changeStatus} />
                ))}</tbody>
              </table>
            </div>
          </>
        )}
        {!loading && !directory.failed && customers && !visible.length && (
          <div className="nx-admin-state nx-customer-empty">
            <h3>{customers.length ? "No matching customers" : "No customers yet"}</h3>
            {customers.length > 0 && <p>Try another search or clear the filters.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

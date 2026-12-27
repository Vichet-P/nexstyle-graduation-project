import { BUSINESS_TIME_ZONE } from "../../utils/businessTime";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { CalendarDays, KeyRound, Pencil, Plus, RefreshCw, Shield, UserCheck, UserMinus } from "lucide-react";
import StaffAccountDialog from "../../components/admin/staff-management/StaffAccountDialog";
import { useStaffDirectory } from "../../components/admin/staff-management/useStaffDirectory";
import "./admin-staff.css";

const date = new Intl.DateTimeFormat(undefined, { timeZone: BUSINESS_TIME_ZONE, dateStyle: "medium" });
const number = new Intl.NumberFormat();
const statusLabels = { active: "Active", disabled: "Disabled", unknown: "Unavailable" };
const statusOf = account => account.isActive === true ? "active" : account.isActive === false ? "disabled" : "unknown";
const normalize = value => String(value ?? "").toLowerCase();

function StaffMetrics({ accounts }) {
  const staff = accounts.filter(account => account.role === "STAFF");
  const countsAvailable = staff.every(account => typeof account.isActive === "boolean");
  const metrics = [
    ["Staff accounts", staff.length],
    ["Active staff", countsAvailable ? staff.filter(account => account.isActive === true).length : null],
    ["Disabled staff", countsAvailable ? staff.filter(account => account.isActive === false).length : null],
    ["Administrators", accounts.filter(account => account.role === "ADMIN").length],
  ];

  return <dl className="ast-metrics" aria-label="Account totals">
    {metrics.map(([title, value]) => <div className="nx-admin-panel ast-metric" key={title}>
      <dt>{title}</dt><dd>{value === null ? "Unavailable" : number.format(value)}</dd>
    </div>)}
  </dl>;
}

function StaffRow({ account, locked, open }) {
  const { id, name, email, role, createdAt } = account;
  const displayName = name?.trim() || "Unnamed account";
  const initials = name?.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  const status = statusOf(account);
  const actionName = status === "active" ? "Disable" : "Enable";
  const ActionIcon = status === "active" ? UserMinus : UserCheck;
  const label = `${displayName}, ID ${id}`;

  return <tr>
    <th scope="row">
      <div className="ast-identity">
        <span className="ast-avatar" aria-hidden="true">{initials || "?"}</span>
        <div>
          <strong>{displayName}</strong>
          <p className="ast-email">{email || "Email unavailable"}</p>
          <p className="ast-muted">ID {id}</p>
        </div>
      </div>
    </th>
    <td>{role === "ADMIN" ? "Administrator" : role === "STAFF" ? "Staff" : "Unavailable"}</td>
    <td><span className={`nx-admin-status${status === "active" ? " nx-admin-status--success" : status === "disabled" ? " nx-admin-status--warning" : ""}`}>
      {statusLabels[status]}
    </span></td>
    <td>{createdAt && Number.isFinite(Date.parse(createdAt)) ? date.format(new Date(createdAt)) : "Unavailable"}</td>
    <td>
      {role === "STAFF" ? <div className="ast-row-actions">
        <button type="button" className="nx-admin-button ast-secondary ast-icon" aria-label={`Edit ${label}`}
          title="Edit account" disabled={locked} onClick={event => open("edit", account, event.currentTarget)}>
          <Pencil size={16} aria-hidden="true" />
        </button>
        <button type="button" className="nx-admin-button ast-secondary ast-icon" aria-label={`Reset password for ${label}`}
          title="Reset password" disabled={locked} onClick={event => open("password", account, event.currentTarget)}>
          <KeyRound size={16} aria-hidden="true" />
        </button>
        {status !== "unknown" && <button type="button" className={`nx-admin-button ast-secondary ast-icon${status === "active" ? " ast-disable" : ""}`}
          aria-label={`${actionName} ${label}`} title={`${actionName} account`} disabled={locked}
          onClick={event => open(actionName.toLowerCase(), account, event.currentTarget)}>
          <ActionIcon size={16} aria-hidden="true" />
        </button>}
      </div> : <span className="ast-muted">{role === "ADMIN" ? "Read-only here" : "Unavailable"}</span>}
    </td>
  </tr>;
}

export default function StaffManagement() {
  const { rows, failure, pending, feedback, refresh, save } = useStaffDirectory();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [action, setAction] = useState(null);
  const opener = useRef(null);
  const heading = useRef(null);
  const keyword = search.trim().toLowerCase();
  const filtered = Boolean(keyword || role || status);
  const locked = Boolean(pending || failure);
  const visible = (rows ?? []).filter(account => {
    if (role && account.role !== role) return false;
    if (status && statusOf(account) !== status) return false;
    return !keyword || [account.id, account.name, account.email, account.phone].some(value => normalize(value).includes(keyword));
  });

  useEffect(() => {
    if (action || !opener.current) return;
    const button = opener.current;
    opener.current = null;
    (button.isConnected && !button.disabled ? button : heading.current)?.focus();
  }, [action]);

  function open(kind, target, trigger) {
    if (locked || (target && target.role !== "STAFF")) return;
    opener.current = trigger;
    setAction({ kind, target });
  }

  function clearFilters() {
    setSearch("");
    setRole("");
    setStatus("");
  }

  return <div className="admin-staff-management">
    <header className="ast-header">
      <div>
        <h1 className="nx-admin-page-title" ref={heading} tabIndex={-1}>Staff Management</h1>
        <p className="ast-muted">Manage staff accounts, access status, and sign-in credentials.</p>
      </div>
      <div className="nx-admin-toolbar ast-actions">
        <button className="nx-admin-button ast-secondary" type="button" disabled={Boolean(pending)} onClick={() => void refresh()}>
          <RefreshCw size={16} aria-hidden="true" />{pending === "refresh" ? "Refreshing…" : "Refresh"}
        </button>
        <button className="nx-admin-button nx-admin-button--primary" type="button" disabled={locked}
          onClick={event => open("create", null, event.currentTarget)}>
          <Plus size={16} aria-hidden="true" />Add staff
        </button>
      </div>
    </header>

    {feedback && <p className={`ast-feedback${feedback.warning ? " ast-feedback--warning" : ""}`} role="status">{feedback.text}</p>}
    {failure && <p className="ast-feedback ast-feedback--error" role="alert">
      {failure === "uncertain" ? "The last change could not be confirmed. Refresh the directory before making more changes."
        : rows ? "The directory could not refresh. Showing the last available account data." : "Staff accounts could not load. Use Refresh to try again."}
    </p>}

    {rows === null ? <p className="nx-admin-panel nx-admin-state" role="status">
      {failure ? "Staff directory unavailable." : "Loading staff accounts…"}
    </p> : <>
      <StaffMetrics accounts={rows} />
      <section className="nx-admin-panel ast-directory" aria-labelledby="ast-directory-title">
        <header className="ast-directory-top">
          <div>
            <h2 className="nx-admin-section-title" id="ast-directory-title">Account directory</h2>
            <p className="ast-muted">Search and filters cover all staff and administrator accounts in the directory.</p>
          </div>
          <p className="ast-muted" role="status">{number.format(visible.length)} of {number.format(rows.length)} accounts</p>
        </header>
        <div className="ast-filters">
          <label>Search accounts
            <input className="nx-admin-control" type="search" value={search} onChange={event => setSearch(event.target.value)}
              placeholder="Name, email, ID or phone" />
          </label>
          <label>Role
            <select className="nx-admin-control" value={role} onChange={event => setRole(event.target.value)}>
              <option value="">All roles</option>
              <option value="STAFF">Staff</option>
              <option value="ADMIN">Administrator</option>
            </select>
          </label>
          <label>Account status
            <select className="nx-admin-control" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </label>
          {filtered && <button type="button" className="nx-admin-button ast-secondary" onClick={clearFilters}>Clear filters</button>}
        </div>
        {visible.length > 0 ? <>
          <p className="ast-directory-note ast-muted">Administrator accounts are read-only here.<span> Scroll the table to reach staff actions.</span></p>
          <div className="nx-admin-table-scroll ast-table" tabIndex={0} role="region" aria-label="Staff accounts">
            <table className="nx-admin-table">
              <thead><tr>
                <th scope="col">Account</th><th scope="col">Role</th><th scope="col">Status</th>
                <th scope="col">Created</th><th scope="col">Actions</th>
              </tr></thead>
              <tbody>{visible.map(account => <StaffRow key={account.id} account={account} locked={locked} open={open} />)}</tbody>
            </table>
          </div>
        </> : <div className="nx-admin-state">
          <strong>{filtered ? "No matching accounts" : "No staff accounts found"}</strong>
          <p>{filtered ? "Try another search or clear the filters." : "Add a staff account to get started."}</p>
        </div>}
      </section>
    </>}

    <nav className="ast-related" aria-label="Related staff tools">
      <Link to="/admin/permissions"><Shield size={16} aria-hidden="true" />Manage permissions</Link>
      <Link to="/admin/schedules"><CalendarDays size={16} aria-hidden="true" />Manage schedules</Link>
    </nav>

    {action && <StaffAccountDialog action={action} pending={pending} blocked={Boolean(failure)}
      save={save} refresh={refresh} dismiss={() => setAction(null)} />}
  </div>;
}

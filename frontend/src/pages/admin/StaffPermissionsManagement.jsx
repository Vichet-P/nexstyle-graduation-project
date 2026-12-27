import { useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, RefreshCw, UserRound } from "lucide-react";
import StaffPermissionEditor from "../../components/admin/staff-permissions/StaffPermissionEditor";
import { usePermissionDirectory } from "../../components/admin/staff-permissions/usePermissionDirectory";
import "./admin-permissions.css";

const searchable = value => String(value ?? "").toLowerCase();

function AccountPicker({ accounts, selected, locked, select }) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const filtered = accounts.filter(account => !term || [account.id, account.name, account.email]
    .some(value => searchable(value).includes(term)));

  return <section className="nx-admin-panel apm-picker" aria-labelledby="apm-accounts-title">
    <header className="apm-picker-top">
      <h2 className="nx-admin-section-title" id="apm-accounts-title">Accounts</h2>
      <p className="apm-muted">Search the staff and administrator directory.</p>
      <label className="apm-search">Search accounts
        <input className="nx-admin-control" type="search" placeholder="Name, email or ID" value={search}
          onChange={event => setSearch(event.target.value)} />
      </label>
    </header>
    {filtered.length ? <ul className="apm-accounts" aria-label="Choose an account">
      {filtered.map(account => {
        const name = account.name?.trim() || "Unnamed account";
        const initials = account.name?.trim().split(/\s+/).slice(0, 2)
          .map(word => Array.from(word)[0]).join("").toUpperCase();
        const role = account.role === "ADMIN" ? "Administrator" : "Staff";
        const status = account.isActive === true ? "Active" : account.isActive === false ? "Disabled" : "Status unavailable";
        return <li key={account.id}>
          <button type="button" className="apm-account" aria-pressed={account.id === selected?.id} disabled={locked}
            aria-label={`${name}, ID ${account.id}`} onClick={() => select(account.id)}>
            <span className="apm-avatar" aria-hidden="true">{initials || <UserRound size={16} />}</span>
            <span className="apm-account-copy">
              <strong>{name} <small>· ID {account.id}</small></strong>
              <span className="apm-muted">{account.email || "Email unavailable"}</span>
              <span className="apm-account-meta">{role} · {status}{account.role === "ADMIN" ? " · Read-only" : ""}</span>
            </span>
          </button>
        </li>;
      })}
    </ul> : <p className="nx-admin-state">{term ? "No matching accounts." : "No staff or administrator accounts found."}</p>}
    {term && selected && !filtered.some(account => account.id === selected.id) &&
      <p className="apm-picker-filter-note apm-muted">The selected account is outside these search results.</p>}
  </section>;
}

export default function StaffPermissionsManagement() {
  const state = usePermissionDirectory();
  const { directory, refreshing, pending, selected, select, refresh } = state;

  return <div className="admin-permissions">
    <header className="apm-header">
      <div>
        <h1 className="nx-admin-page-title">Permissions</h1>
        <p className="apm-muted">Review and manage direct permission assignments for staff accounts.</p>
      </div>
      <div className="nx-admin-toolbar">
        <Link className="nx-admin-button apm-secondary" to="/admin/staff"><ArrowLeft size={16} aria-hidden="true" />Staff Management</Link>
        <button className="nx-admin-button apm-secondary" type="button" disabled={refreshing || pending !== null}
          onClick={refresh}><RefreshCw size={16} aria-hidden="true" />{refreshing ? "Refreshing…" : "Refresh"}</button>
      </div>
    </header>

    {directory.failed && <p className="apm-notice apm-notice--error" role="alert">{directory.accounts
      ? "The directory or permission catalog could not refresh. Showing the last loaded information. Use Refresh before making changes."
      : "The staff directory or permission catalog could not load. Use Refresh to try again."}</p>}

    {directory.accounts === null
      ? <div className="nx-admin-panel nx-admin-state" role="status">{directory.failed
        ? "Permission information is unavailable." : "Loading staff directory and permission catalog…"}</div>
      : <div className="apm-workspace">
        <AccountPicker accounts={directory.accounts} selected={selected} locked={pending !== null} select={select} />
        <StaffPermissionEditor catalog={directory.catalog} selected={selected} snapshot={state.snapshot}
          refreshing={refreshing} loadingAssignments={state.loadingAssignments} disabled={state.disabled}
          pending={pending} feedback={state.feedback} toggle={state.toggle} />
      </div>}
  </div>;
}

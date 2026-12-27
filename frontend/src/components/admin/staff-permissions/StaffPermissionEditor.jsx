import { Fragment } from "react";

const groupForKey = {
  MANAGE_ORDERS: "Orders and commerce",
  MANAGE_PROMOTIONS: "Orders and commerce",
  MANAGE_PRODUCTS: "Products and inventory",
  VIEW_INVENTORY: "Products and inventory",
  MANAGE_INVENTORY: "Products and inventory",
  MANAGE_SUPPORT: "Customer support",
  VIEW_REPORTS: "Reports and operations",
  VIEW_NOTIFICATIONS: "Reports and operations",
};
const groups = ["Orders and commerce", "Products and inventory", "Customer support", "Reports and operations", "Other permissions"];
const explanations = {
  VIEW_NOTIFICATIONS: "This legacy catalog entry grants no additional access. Staff can open their own feed. Order, inventory and support alerts require the corresponding module permission.",
};

const permissionLabel = name => String(name || "Unnamed permission").replaceAll("_", " ").toLowerCase()
  .replace(/^./, character => character.toUpperCase());

function PermissionRow({ permission, assigned, pending, disabled, toggle }) {
  const { id, name, description } = permission;
  const hint = (Object.hasOwn(explanations, name) ? explanations[name] : description) || "Description unavailable.";
  return <label className="apm-permission-row">
    <input type="checkbox" checked={assigned} aria-disabled={disabled} aria-labelledby={`apm-name-${id}`} aria-describedby={`apm-description-${id}`}
      onChange={() => { if (!disabled) void toggle(permission); }} />
    <span className="apm-permission-copy">
      <span className="apm-name" id={`apm-name-${id}`}>{permissionLabel(name)}</span>
      <span id={`apm-description-${id}`} className="apm-muted">{hint}</span>
      <code className="apm-key">{name}</code>
    </span>
    <span aria-hidden="true" className={`apm-assignment-state${assigned ? " is-assigned" : ""}`}>
      {pending ? "Saving…" : assigned ? "Assigned" : "Unassigned"}
    </span>
  </label>;
}

export default function StaffPermissionEditor({
  catalog, selected, snapshot, refreshing, loadingAssignments, disabled, pending, feedback, toggle,
}) {
  const rows = snapshot.rows;
  const assigned = new Set(rows?.map(row => row.permissionId));
  const catalogIds = new Set(catalog.map(item => item.id));
  const uncatalogued = rows?.filter(row => !catalogIds.has(row.permissionId)) ?? [];

  return <section className="nx-admin-panel apm-editor" aria-labelledby="apm-editor-title">
    <header className="apm-editor-top">
      <div>
        <h2 id="apm-editor-title" className="nx-admin-section-title">{selected?.name?.trim() || "Permission editor"}</h2>
        {selected && <p className="apm-muted">ID {selected.id} · {selected.email || "Email unavailable"}</p>}
      </div>
      {selected?.role === "STAFF" && rows && <span className="nx-admin-status nx-admin-status--info">{assigned.size} assigned</span>}
    </header>
    {!selected ? <p className="nx-admin-state">Choose an account to review permissions.</p>
      : selected.role === "ADMIN" ? <p className="apm-notice">Administrators bypass staff permission checks. This account is read-only here.</p>
        : <>
          <p className="apm-muted apm-editor-guide">Each checkbox saves one direct assignment for this account.</p>
          {selected.isActive === false && <p className="apm-notice">This account is disabled. Its assignments are stored, and sign-in is blocked.</p>}
          {feedback && <p role={feedback.type === "error" ? "alert" : "status"}
            className={`apm-notice apm-notice--${feedback.type}`}>{feedback.message}</p>}
          {snapshot.failed && !loadingAssignments && <p role="alert" className="apm-notice apm-notice--error">{rows
            ? "Assignments could not refresh. Showing the last confirmed assignments. Use Refresh to recheck."
            : "Assignments could not load for this account. Use Refresh to try again."}</p>}
          {loadingAssignments && <p role="status" className="apm-muted">{rows ? "Checking assignments…" : "Loading assignments…"}</p>}
          {pending !== null && <p role="status" className="apm-muted">Saving the permission change for account {selected.id}…</p>}
          {rows && <>
            {rows.length === 0 && !snapshot.failed && !loadingAssignments &&
              <p className="apm-notice">No permissions are directly assigned to this account.</p>}
            {catalog.length === 0 && <p className="apm-muted">No permission definitions are available in the catalog.</p>}
            <div className="apm-permission-list" aria-busy={loadingAssignments || refreshing}>
              {groups.map((group, index) => {
                const entries = catalog.filter(item => (Object.hasOwn(groupForKey, item.name) ? groupForKey[item.name] : "Other permissions") === group);
                if (!entries.length) return null;
                return <Fragment key={group}>
                  <h3 id={`apm-group-${index}`} className="apm-group-name">{group}</h3>
                  <div role="group" aria-labelledby={`apm-group-${index}`}>
                    {entries.map(permission => <PermissionRow key={permission.id} permission={permission}
                      assigned={assigned.has(permission.id)} pending={pending === permission.id} disabled={disabled} toggle={toggle} />)}
                  </div>
                </Fragment>;
              })}
            </div>
            {uncatalogued.length > 0 && <section className="apm-uncatalogued" aria-labelledby="apm-uncatalogued-title">
              <h3 id="apm-uncatalogued-title" className="apm-group-name">Assignments outside the catalog</h3>
              <p className="apm-muted">These assignments are read-only until their definitions are available.</p>
              <ul>{uncatalogued.map(row => <li key={row.permissionId}>
                <code className="apm-key">{row.permission?.name || `Permission ID ${row.permissionId}`}</code>
                <span className="nx-admin-status">Read-only</span>
              </li>)}</ul>
            </section>}
          </>}
        </>}
  </section>;
}

import { useMemo, useState } from "react";
import { useOutletContext } from "react-router";
import { RefreshCw } from "lucide-react";
import { useAuth } from "../../hooks";
import { compareSizes } from "../../utils/productSizes";
import { variantColor } from "../../utils/productVariants";
import { InventoryMetrics, InventoryTable } from "../../components/staff/inventory/InventoryTable";
import { quantity, validStock } from "../../components/staff/inventory/staffInventoryPresentation";
import { classifyStock, stockStates, sumStock } from "../../utils/stockStatus";
import { useStaffInventory } from "../../components/staff/inventory/useStaffInventory";
import "./staff-inventory.css";

function InventoryWorkspace({ user }) {
  const { view, pending, outcome, refresh, save } = useStaffInventory(user.id, user.role);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [drafts, setDrafts] = useState({});
  const [rowErrors, setRowErrors] = useState({});
  const keyword = search.trim().toLowerCase();
  const filtered = Boolean(keyword || status);
  const groups = useMemo(() => {
    const products = new Map(view.catalog?.map(product => [product.id, product]));
    const indexed = new Map();
    for (const row of view.rows ?? []) {
      if (!indexed.has(row.productId)) indexed.set(row.productId, []);
      indexed.get(row.productId).push(row);
    }
    return [...indexed.entries()].map(([id, rows]) => {
      const visible = rows.filter(row => (!status || classifyStock(row.stock) === status) &&
        (!keyword || [row.productName, row.categoryName, variantColor(row), row.size, row.productId]
          .some(value => String(value ?? "").toLowerCase().includes(keyword)))).sort(compareSizes);
      return { row: rows[0], product: products.get(id), allStock: sumStock(rows), visible };
    }).filter(group => group.visible.length);
  }, [view.rows, view.catalog, keyword, status]);
  const visibleCount = groups.reduce((sum, group) => sum + group.visible.length, 0);

  function onDraft(id, value) {
    setDrafts(previous => ({ ...previous, [id]: value }));
    setRowErrors(previous => ({ ...previous, [id]: "" }));
  }

  async function onSave(id, value) {
    if (!view.canEdit || pending !== null || value === undefined) return;
    if (!validStock(value)) {
      setRowErrors(previous => ({ ...previous, [id]: "Enter a whole stock quantity from 0 to 2,147,483,647." }));
      return;
    }
    if (Number(value) === view.rows.find(row => row.id === id)?.stock) return;
    if (await save(id, value)) {
      setDrafts(previous => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
    }
  }

  function retry() {
    if (view.state === "forbidden") {
      setDrafts({});
      setRowErrors({});
    }
    void refresh();
  }

  return <div className="staff-inventory-page">
    <header className="si-header">
      <div>
        <h1>Staff Inventory</h1>
        <p className="si-muted">Review inventory by product, color and size.</p>
      </div>
      <button type="button" className="nxs-action si-primary" disabled={pending !== null} onClick={retry}>
        <RefreshCw size={16} aria-hidden="true" />{pending === "refresh" ? "Refreshing…" : "Refresh"}
      </button>
    </header>
    {view.state === "loading" && <p role="status" className="si-panel si-state">Loading inventory…</p>}
    {view.state === "checking-access" && <p role="status" className="si-panel si-state">Checking inventory access…</p>}
    {view.state === "forbidden" && <p role="alert" className="si-notice si-error">You do not have access to inventory. Refresh to check your access again.</p>}
    {view.state === "error" && <p role="alert" className="si-notice si-error">{view.rows
      ? "Inventory could not refresh. Showing last confirmed size records. Refresh before making changes."
      : "Inventory could not load. Use Refresh to try again."}</p>}
    {outcome && view.state !== "forbidden" && <p role={outcome.type === "error" ? "alert" : "status"}
      className={`si-notice si-${outcome.type}`}>{outcome.text}</p>}

    {view.rows && <>
      <InventoryMetrics rows={view.rows} />
      <section className="si-panel" aria-label="Stock by size">
        <header className="si-list-header">
          <div>
            <h2>Stock by size</h2>
            <p className="si-muted">Search and filters cover all {quantity(view.rows.length)} inventory size records.</p>
          </div>
          <p className="si-muted" role="status">{quantity(visibleCount)} of {quantity(view.rows.length)} size records</p>
        </header>
        <div className="si-filters">
          <label>Search inventory
            <input type="search" placeholder="Product, category, color, size or ID" value={search}
              onChange={event => setSearch(event.target.value)} />
          </label>
          <label>Size status
            <select value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(stockStates).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {filtered && <button type="button" className="nxs-action" onClick={() => { setSearch(""); setStatus(""); }}>Clear filters</button>}
        </div>
        {view.state === "ready" && !view.canEdit && <p className="si-note si-muted">
          {view.confirmedReadOnly ? "Read-only inventory. This account can view stock quantities."
            : "Stock editing access could not be verified. Use Refresh to check again."}
        </p>}
        {view.state === "ready" && !view.catalog && <p className="si-note si-muted">Product-level stock and brand information could not load.</p>}
        {groups.length > 0 ? <>
          <p className="si-note si-muted">All variants includes records hidden by filters. Parent stock is shown when available.</p>
          <p className="si-scroll-hint si-note si-muted">Scroll the table for more columns.</p>
          <InventoryTable groups={groups} canEdit={view.canEdit} pending={pending}
            drafts={drafts} rowErrors={rowErrors} onDraft={onDraft} onSave={onSave} />
        </> : <p className="si-state">{view.rows.length ? "No inventory records match your filters." : "No inventory size records were returned."}</p>}
      </section>
    </>}
  </div>;
}

export default function StaffInventory() {
  const { user, isAuthenticated } = useAuth();
  const moduleStatus = useOutletContext();
  const inventoryWrite = moduleStatus?.("inventoryWrite");
  return isAuthenticated && user ? <InventoryWorkspace key={`${user.id}:${user.role}:${inventoryWrite}`} user={user} /> : null;
}

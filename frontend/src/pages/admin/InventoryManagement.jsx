import { BUSINESS_TIME_ZONE } from "../../utils/businessTime";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { Archive, ImageOff, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { productSizeApi } from "../../api/productSizeApi";
import { useInventoryData } from "../../components/admin/inventory/useInventoryData";
import { getProductImage } from "../../utils/getProductImage";
import { compareSizes } from "../../utils/productSizes";
import { variantColor, variantLabel } from "../../utils/productVariants";
import { classifyStock, inStockRange, isStockQuantity, lowStockRange, stockStates, sumStock } from "../../utils/stockStatus";
import "./admin-inventory.css";

const sizes = ["S", "M", "L", "XL"];
const initialSize = { productId: "", size: "S", stock: "0" };
const integer = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat(undefined, { timeZone: BUSINESS_TIME_ZONE, dateStyle: "medium" });
const MAX_STOCK = 2147483647;
const number = value => isStockQuantity(value) ? integer.format(value) : "Unavailable";
const validStock = value => value.trim() !== "" && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= MAX_STOCK;
const stockError = "Enter a whole stock quantity from 0 to 2,147,483,647.";
const actionLabels = { update: "Stock updated.", add: "Size added.", remove: "Size removed." };

function mutationError(kind, error) {
  if (error.uncertain) return "The change could not be confirmed. Refresh inventory before trying again.";
  if (error.duplicate && kind === "add") return "This product already has that size. Choose another size.";
  if (error.status === 404) return "This product or size is no longer available. Refresh inventory and try again.";
  if (error.status === 403) return "You do not have permission to make this inventory change.";
  if (error.status === 409 && error.message) return error.message;
  return { update: "Stock could not be saved.", add: "The size could not be added.", remove: "The size could not be removed." }[kind];
}

function Thumbnail({ src }) {
  const [failed, setFailed] = useState(false);
  return <span className="avi-photo">
    {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      : <ImageOff size={17} aria-hidden="true" />}
  </span>;
}

function Metrics({ rows }) {
  const buckets = rows.reduce((counts, row) => {
    counts[classifyStock(row.stock)]++;
    return counts;
  }, { IN_STOCK: 0, LOW_STOCK: 0, OUT_OF_STOCK: 0, UNAVAILABLE: 0 });
  const units = sumStock(rows);
  const stats = [
    ["Units across sizes", number(units), "Sum of saved size stock"],
    ["In-stock sizes", number(buckets.IN_STOCK), inStockRange],
    ["Low-stock sizes", number(buckets.LOW_STOCK), lowStockRange],
    ["Out-of-stock sizes", number(buckets.OUT_OF_STOCK), "0 units"],
  ];
  return <>
    <dl className="avi-metrics" aria-label="Inventory summary">
      {stats.map(([label, value, description]) => <div className="nx-admin-panel avi-metric" key={label}>
        <dt>{label}</dt><dd>{value}</dd><dd className="avi-muted">{description}</dd>
      </div>)}
    </dl>
    {buckets.UNAVAILABLE > 0 && <p className="avi-muted">{number(buckets.UNAVAILABLE)} size {buckets.UNAVAILABLE === 1 ? "row has" : "rows have"} unavailable stock.</p>}
  </>;
}

function InventoryTable({ groups, disabled, pending, drafts, rowError, setStock, update, remove, showDiscrepancies }) {
  return <div className="nx-admin-table-scroll avi-table" tabIndex={0} role="region" aria-label="Inventory table">
    <table className="nx-admin-table">
      <thead><tr>
        <th scope="col">Product</th>
        <th scope="col">Stock comparison</th>
        <th scope="col">Color</th>
        <th scope="col">Size</th>
        <th scope="col">Status</th>
        <th scope="col">Sold units</th>
        <th scope="col">Variant stock</th>
        <th scope="col">Remove</th>
      </tr></thead>
      {groups.map(({ productId, productName, categoryName, product, photo, sizeTotal, visible }) => {
        const mismatch = showDiscrepancies && Number.isSafeInteger(product?.stock) && sizeTotal !== null && product.stock !== sizeTotal;
        return <tbody key={productId}>
          {visible.map((row, index) => {
            const name = `${row.productName}, product ${row.productId}, ${variantColor(row)}, size ${row.size}`;
            const [label, tone] = stockStates[classifyStock(row.stock)];
            const editing = pending?.id === row.id;
            const error = rowError?.id === row.id ? rowError.message : "";
            const value = drafts[row.id] ?? (Number.isSafeInteger(row.stock) ? String(row.stock) : "");
            return <tr key={row.id}>
              {index === 0 && <>
                <th scope="rowgroup" rowSpan={visible.length} className="avi-identity-cell">
                  <div className="avi-identity">
                    <Thumbnail src={photo} key={photo} />
                    <div>
                      <Link to={`/admin/products/edit/${productId}`} className="avi-product-name">{productName}</Link>
                      <p className="avi-muted">ID {productId} · {categoryName}</p>
                      {product?.brand && <p className="avi-muted">{product.brand}</p>}
                    </div>
                  </div>
                </th>
                <td rowSpan={visible.length} className="avi-comparison">
                  <dl>
                    <div><dt>Saved product</dt><dd>{number(product?.stock)}</dd></div>
                    <div><dt>All variants</dt><dd>{number(sizeTotal)}</dd></div>
                  </dl>
                  {mismatch && <span className="nx-admin-status nx-admin-status--warning">Stock differs</span>}
                </td>
              </>}
              <td className="avi-color">{variantColor(row)}</td>
              <th scope="row" className="avi-size">
                {row.size}
                {row.createdAt && Number.isFinite(Date.parse(row.createdAt)) &&
                  <span className="avi-muted" title="Date size was added">{date.format(new Date(row.createdAt))}</span>}
              </th>
              <td><span className={`nx-admin-status${tone ? " nx-admin-status--" + tone : ""}`}>{label}</span></td>
              <td>{number(row.soldQuantity)}</td>
              <td className="avi-stock-cell">
                <form className="avi-stock-form" noValidate onSubmit={event => { event.preventDefault(); update(row, value); }}>
                  <input className="nx-admin-control" type="number" inputMode="numeric" min="0" max={MAX_STOCK} step="1"
                    aria-label={`Stock for ${name}`} aria-invalid={error === stockError} aria-describedby={error ? `avi-error-${row.id}` : undefined}
                    placeholder={value === "" && !Number.isSafeInteger(row.stock) ? "Unknown" : undefined}
                    value={value} onChange={event => setStock(row.id, event.target.value)} disabled={disabled} />
                  <button type="submit" className="nx-admin-button avi-secondary avi-icon" disabled={disabled}
                    title="Save stock" aria-label={`Save stock for ${name}`}>
                    {editing && pending.kind === "update" ? <RefreshCw size={16} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
                  </button>
                </form>
                {editing && <p className="avi-muted" role="status">{pending.kind === "update" ? "Saving stock…" : "Removing size…"}</p>}
                {!editing && drafts[row.id] !== undefined && <p className="avi-muted">Saved stock {number(row.stock)}</p>}
                {error && <p id={`avi-error-${row.id}`} role="alert" className="avi-error">{error}</p>}
              </td>
              <td className="avi-remove-cell">
                <button type="button" className="nx-admin-button avi-secondary avi-icon avi-remove" disabled={disabled}
                  onClick={() => remove(row)} title="Remove size" aria-label={`Remove ${name}`}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </td>
            </tr>;
          })}
        </tbody>;
      })}
    </table>
  </div>;
}

export default function InventoryManagement() {
  const { rows, products, rowFailure, productFailure, pending, refresh, mutate } = useInventoryData();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [drafts, setDrafts] = useState({});
  const [rowError, setRowError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(initialSize);
  const [formError, setFormError] = useState("");
  const dialog = useRef(null);
  const addButton = useRef(null);
  const heading = useRef(null);
  const disabled = Boolean(pending || rowFailure);
  const adding = pending?.kind === "add";
  useEffect(() => {
    if (notice?.kind === "add" && !pending && dialog.current?.open) dialog.current.close();
  }, [notice, pending]);

  const keyword = search.trim().toLowerCase();
  const filtered = Boolean(keyword || status);
  const grouped = useMemo(() => {
    const byProduct = new Map((products || []).map(product => [product.id, product]));
    const groups = new Map();
    for (const row of rows || []) {
      const group = groups.get(row.productId);
      if (group) {
        group.rows.push(row);
      } else {
        const product = byProduct.get(row.productId);
        groups.set(row.productId, {
          productId: row.productId, productName: row.productName, categoryName: row.categoryName,
          photo: row.image || getProductImage(product), product, rows: [row],
        });
      }
    }
    return [...groups.values()].map(group => ({ ...group, sizeTotal: sumStock(group.rows), rows: group.rows.sort(compareSizes) }));
  }, [rows, products]);

  const visible = grouped.map(group => ({
    ...group,
    visible: group.rows.filter(row =>
      (!status || classifyStock(row.stock) === status) &&
      (!keyword || [row.productName, row.categoryName, variantColor(row), row.size, row.productId]
        .some(value => String(value ?? "").toLowerCase().includes(keyword)))),
  })).filter(group => group.visible.length);
  const visibleRows = visible.reduce((sum, group) => sum + group.visible.length, 0);

  const clearFilters = () => { setSearch(""); setStatus(""); };
  const setStock = (id, value) => {
    setDrafts(previous => ({ ...previous, [id]: value }));
    if (rowError?.id === id) setRowError(null);
  };
  const beforeAction = () => { setNotice(null); setRowError(null); };
  const reportSuccess = (kind, refreshed) => setNotice({
    kind, warning: !refreshed,
    text: actionLabels[kind] + (refreshed ? "" : " Some inventory data could not refresh. Use Refresh to get the latest values."),
  });
  const clearDraft = id => setDrafts(previous => {
    const next = { ...previous };
    delete next[id];
    return next;
  });

  const confirmDiscrepancy = productId => {
    const group = grouped.find(row => row.productId === Number(productId));
    if (productFailure || !Number.isSafeInteger(group?.product?.stock) ||
        group.sizeTotal === null || group.product.stock === group.sizeTotal) return true;
    return window.confirm("Saved product stock differs from the variant total. This stock change will recalculate the product total. Continue?");
  };

  const update = async (row, value) => {
    if (disabled) return;
    if (!validStock(value)) {
      setRowError({ id: row.id, message: stockError });
      return;
    }
    if (Number(value) === row.stock || !confirmDiscrepancy(row.productId)) return;
    beforeAction();
    const result = await mutate("update", row.id, () => productSizeApi.updateProductSize(row.id, value));
    if (!result) return;
    if (result.success) {
      clearDraft(row.id);
      reportSuccess("update", result.refreshed);
    } else setRowError({ id: row.id, message: mutationError("update", result) });
  };

  const remove = async row => {
    if (disabled || !window.confirm(`Remove ${variantLabel(row)} from ${row.productName} (#${row.productId})? The server will recalculate saved product stock from the remaining sizes.`)) return;
    beforeAction();
    const result = await mutate("remove", row.id, () => productSizeApi.deleteProductSize(row.id));
    if (!result) return;
    if (result.success) {
      clearDraft(row.id);
      reportSuccess("remove", result.refreshed);
    } else setRowError({ id: row.id, message: mutationError("remove", result) });
  };

  const openAdd = () => {
    setNotice(null);
    setForm(initialSize);
    setFormError("");
    dialog.current.showModal();
  };
  const editForm = (field, value) => {
    setForm(previous => ({ ...previous, [field]: value }));
    setFormError("");
  };
  const add = async event => {
    event.preventDefault();
    if (disabled || productFailure) return;
    if (!validStock(form.stock)) {
      setFormError(stockError);
      return;
    }
    if (!confirmDiscrepancy(form.productId)) return;
    setFormError("");
    beforeAction();
    const result = await mutate("add", form.productId, () => productSizeApi.addProductSizes(form.productId, [
      { size: form.size, stock: Number(form.stock) },
    ]));
    if (!result) return;
    if (result.success) {
      reportSuccess("add", result.refreshed);
    } else setFormError(mutationError("add", result));
  };

  return <div className="admin-inventory">
    <header className="avi-header">
      <div>
        <h1 className="nx-admin-page-title" ref={heading} tabIndex={-1}>Inventory</h1>
        <p className="avi-muted">Review saved stock by product, color and size.</p>
      </div>
      <div className="nx-admin-toolbar avi-actions">
        <Link to="/admin/products" className="nx-admin-button avi-secondary"><Archive size={16} aria-hidden="true" />Products</Link>
        <button type="button" className="nx-admin-button avi-secondary" onClick={() => { setNotice(null); void refresh(); }} disabled={Boolean(pending)}>
          <RefreshCw size={16} aria-hidden="true" />{pending?.kind === "refresh" ? "Refreshing…" : "Refresh"}
        </button>
        <button type="button" className="nx-admin-button nx-admin-button--primary" onClick={openAdd} ref={addButton}
          disabled={disabled || productFailure || !products?.length}>
          <Plus size={16} aria-hidden="true" />Add size
        </button>
      </div>
    </header>

    {notice && <p role="status" className={`avi-notice${notice.warning ? " avi-notice--warning" : ""}`}>{notice.text}</p>}
    {rowFailure && <p role="alert" className="avi-notice avi-notice--error">{rowFailure === "uncertain"
      ? "The last change could not be confirmed. Showing the last loaded size rows."
      : rows ? "Inventory could not refresh. Showing the last loaded size rows. Refresh before making changes."
      : "Inventory could not load. Use Refresh to try again."}</p>}
    {productFailure && <p role="alert" className="avi-notice avi-notice--warning">The product lookup could not refresh. Saved product stock may be stale or unavailable, and Add size is temporarily disabled.</p>}

    {rows === null ? <p role="status" className="nx-admin-panel nx-admin-state">{rowFailure ? "Size data is unavailable." : "Loading inventory…"}</p> : <>
      <Metrics rows={rows} />
      <section className="nx-admin-panel avi-list" aria-labelledby="avi-list-title">
        <header className="avi-list-top">
          <div>
            <h2 id="avi-list-title" className="nx-admin-section-title">Variant stock</h2>
            <p className="avi-muted">Search and stock filters cover all {number(rows.length)} size rows returned by Inventory.</p>
          </div>
          <p className="avi-muted" role="status">{number(visibleRows)} of {number(rows.length)} size rows</p>
        </header>
        <div className="avi-filters">
          <label>Search inventory
            <input type="search" className="nx-admin-control" value={search} onChange={event => setSearch(event.target.value)}
              placeholder="Product, category, color, size or ID" />
          </label>
          <label>Size status
            <select className="nx-admin-control" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(stockStates).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {filtered && <button type="button" className="nx-admin-button avi-secondary" onClick={clearFilters}>Clear filters</button>}
        </div>

        {visibleRows ? <>
          <p className="avi-guide avi-muted">Saved product stock is shown where the product lookup returned it. All variants includes rows hidden by filters. Changing stock recalculates saved product stock on the server.</p>
          <p className="avi-scroll-hint avi-muted">Scroll the table to reach size controls.</p>
          <InventoryTable groups={visible} disabled={disabled} pending={pending} drafts={drafts} rowError={rowError}
            setStock={setStock} update={update} remove={remove} showDiscrepancies={!rowFailure && !productFailure} />
        </> : <div className="nx-admin-state">
          <strong>{filtered ? "No matching sizes" : "No inventory sizes yet"}</strong>
          <p>{filtered ? "Try a different search or stock status." : "Add a size to an existing product to track its stock here."}</p>
        </div>}
      </section>
    </>}

    <dialog className="avi-dialog" ref={dialog} aria-labelledby="avi-add-title" aria-describedby="avi-add-description"
      onCancel={event => { if (adding) event.preventDefault(); }}
      onClose={() => (addButton.current.disabled ? heading.current : addButton.current).focus()}>
      <h2 id="avi-add-title" className="nx-admin-section-title">Add product size</h2>
      <p id="avi-add-description" className="avi-muted">This adds an unspecified size. Use the product editor to add named-color variants. Saving recalculates the product’s stock from all its sizes.</p>
      <form className="avi-add-form" onSubmit={add}>
        <label>Product
          <select className="nx-admin-control" required value={form.productId} disabled={adding}
            onChange={event => editForm("productId", event.target.value)} autoFocus>
            <option value="">Select product</option>
            {(products || []).map(product => <option key={product.id} value={product.id}>#{product.id} {product.name}</option>)}
          </select>
        </label>
        <div className="avi-form-grid">
          <label>Size
            <select className="nx-admin-control" value={form.size} disabled={adding} onChange={event => editForm("size", event.target.value)}>
              {sizes.map(size => <option key={size}>{size}</option>)}
            </select>
          </label>
          <label>Stock quantity
            <input className="nx-admin-control" type="number" inputMode="numeric" min="0" max={MAX_STOCK} step="1" required
              value={form.stock} disabled={adding} onChange={event => editForm("stock", event.target.value)} />
          </label>
        </div>
        {formError && <p role="alert" className="avi-error">{formError}</p>}
        <div className="nx-admin-toolbar avi-actions avi-dialog-actions">
          <button type="button" className="nx-admin-button avi-secondary" disabled={adding} onClick={() => dialog.current.close()}>Cancel</button>
          {(rowFailure || productFailure) && <button type="button" className="nx-admin-button avi-secondary"
            onClick={() => void refresh()} disabled={Boolean(pending)}>{pending ? "Refreshing…" : "Refresh inventory"}</button>}
          <button type="submit" className="nx-admin-button nx-admin-button--primary" disabled={disabled || productFailure}>
            {adding ? "Adding…" : "Save size"}
          </button>
        </div>
      </form>
    </dialog>
  </div>;
}

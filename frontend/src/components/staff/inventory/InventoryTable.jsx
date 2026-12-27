import { useState } from "react";
import { ImageOff, Save } from "lucide-react";
import { classifyStock, inStockRange, lowStockRange, stockStates, sumStock } from "../../../utils/stockStatus";
import { maxStock, quantity } from "./staffInventoryPresentation";
import { variantColor } from "../../../utils/productVariants";

function ProductPhoto({ src }) {
  const [failed, setFailed] = useState(false);
  return <span className="si-photo">{src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
    : <ImageOff size={17} role="img" aria-label="Product photo unavailable" />}</span>;
}

export function InventoryMetrics({ rows }) {
  const counts = rows.reduce((buckets, row) => {
    buckets[classifyStock(row.stock)]++;
    return buckets;
  }, { IN_STOCK: 0, LOW_STOCK: 0, OUT_OF_STOCK: 0, UNAVAILABLE: 0 });
  const metrics = [
    ["Units across sizes", sumStock(rows), "Sum of saved size stock"],
    ["In-stock size records", counts.IN_STOCK, inStockRange],
    ["Low-stock size records", counts.LOW_STOCK, lowStockRange],
    ["Out-of-stock size records", counts.OUT_OF_STOCK, "0 units"],
  ];

  return <>
    <dl className="si-metrics" aria-label="Inventory summary">
      {metrics.map(([label, value, detail]) => <div key={label} className="si-panel si-metric">
        <dt>{label}</dt><dd>{quantity(value)}</dd><dd className="si-muted">{detail}</dd>
      </div>)}
    </dl>
    {counts.UNAVAILABLE > 0 && <p className="si-muted">{quantity(counts.UNAVAILABLE)} {counts.UNAVAILABLE === 1 ? "size record has" : "size records have"} unavailable stock.</p>}
  </>;
}

function EditStock({ row, draft, editing, disabled, error, onDraft, onSave }) {
  const name = `${row.productName}, product ${row.productId}, ${variantColor(row)}, size ${row.size}`;
  return <>
    <form className="si-stock-form" noValidate onSubmit={event => { event.preventDefault(); onSave(row.id, draft); }}>
      <input type="number" inputMode="numeric" min="0" max={maxStock} step="1" placeholder="New stock"
        value={draft ?? ""} disabled={disabled} aria-label={`New stock for ${name}`}
        aria-invalid={Boolean(error)} aria-describedby={error ? `si-error-${row.id}` : undefined}
        onChange={event => onDraft(row.id, event.target.value)} />
      <button className="nxs-icon" type="submit" disabled={disabled || draft === undefined || Number(draft) === row.stock && draft.trim() !== ""}
        title="Save stock" aria-label={`Save stock for ${name}`}><Save size={16} aria-hidden="true" /></button>
    </form>
    {editing && <small role="status">Saving stock…</small>}
    {!editing && draft !== undefined && (
      <small>{draft.trim() !== "" && Number(draft) === row.stock ? "Matches saved stock" : "Unsaved quantity"}</small>
    )}
    {error && <p id={`si-error-${row.id}`} role="alert" className="si-error">{error}</p>}
  </>;
}

export function InventoryTable({ groups, canEdit, pending, drafts, rowErrors, onDraft, onSave }) {
  return <div className="si-table-scroll" role="region" aria-label="Size inventory table" tabIndex={0}>
    <table>
      <thead><tr>
        <th scope="col">Product</th><th scope="col">Color</th><th scope="col">Size</th><th scope="col">Saved stock</th>
        <th scope="col">Stock status</th><th scope="col">Sold units</th>
        {canEdit && <th scope="col">Update size stock</th>}
      </tr></thead>
      {groups.map(({ row, product, allStock, visible }) => <tbody key={row.productId}>
        {visible.map((size, index) => {
          const [label, tone] = stockStates[classifyStock(size.stock)];
          const mismatch = Number.isSafeInteger(product?.stock) && Number.isSafeInteger(allStock) && product.stock !== allStock;
          return <tr key={size.id}>
            {index === 0 && <th scope="rowgroup" rowSpan={visible.length}>
              <div className="si-product">
                <ProductPhoto key={row.image} src={row.image} />
                <div>
                  <strong>{row.productName}</strong>
                  <small>ID {row.productId} · {row.categoryName}</small>
                  {product?.brand && <small>{product.brand}</small>}
                  <small>All variants: {quantity(allStock)}</small>
                  {Number.isSafeInteger(product?.stock) && <small>Parent stock: {quantity(product.stock)}</small>}
                  {mismatch && <span className="si-badge si-warning">Stock differs</span>}
                </div>
              </div>
            </th>}
            <td className="si-color">{variantColor(size)}</td>
            <th scope="row">{size.size}</th>
            <td className="si-saved">{quantity(size.stock)}</td>
            <td><span className={`si-badge si-${tone || "neutral"}`}>{label}</span></td>
            <td>{quantity(size.soldQuantity)}</td>
            {canEdit && <td><EditStock row={size} draft={drafts[size.id]} editing={pending === size.id}
              disabled={pending !== null} error={rowErrors[size.id]} onDraft={onDraft} onSave={onSave} /></td>}
          </tr>;
        })}
      </tbody>)}
    </table>
  </div>;
}

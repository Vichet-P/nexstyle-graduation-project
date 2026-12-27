import { useId, useState } from "react";
import { productSizeApi } from "../../../api/productSizeApi";
import { compareSizes } from "../../../utils/productSizes";
import { classifyStock, stockStates } from "../../../utils/stockStatus";
import { isVariantQuantity, MAX_VARIANT_STOCK, UNSPECIFIED_COLOR } from "../../../utils/productVariants";
import { PRODUCT_FORM_SIZES } from "./productForm.helpers";

const draftKey = "inventory-matrix";
const cellKey = (colorId, size) => `${colorId}:${size}`;
const baselineFor = product => ({
  productStock: product.stock,
  variants: (product.sizes ?? []).map(({ id, stock }) => ({ id, stock })).sort((a, b) => a.id - b.id),
});

export default function InventoryMatrix({ context, colors, variants, mismatch }) {
  const { product, drafts, setDraft, run } = context;
  const [validation, setValidation] = useState("");
  const modeName = useId();
  const unassigned = colors.find(color => color.key === UNSPECIFIED_COLOR);
  const named = colors.filter(color => color !== unassigned);
  const defaultSizes = PRODUCT_FORM_SIZES.filter(size => variants.some(row => row.size === size));
  const saved = new Map(variants.map(row => [cellKey(row.colorId, row.size), row]));
  const sourceStock = size => saved.get(cellKey(unassigned?.id, size))?.stock ?? 0;
  const canAllocate = Boolean(named.length && variants.some(row => row.colorId === unassigned?.id && row.stock > 0));
  const baseline = baselineFor(product);
  const draft = drafts[draftKey];
  const stale = Boolean(draft && JSON.stringify(draft.baseline) !== JSON.stringify(baseline));
  const mode = draft?.mode ?? (canAllocate ? "allocate" : "stock");
  const allocating = mode === "allocate";
  const selectedSizes = draft?.sizes ?? defaultSizes;
  const entries = draft?.entries ?? {};
  const columns = [...new Set([...PRODUCT_FORM_SIZES, ...variants.map(row => row.size)])]
    .map(size => ({ size })).sort(compareSizes).map(row => row.size);
  const rows = [...(unassigned ? [unassigned] : []), ...named];
  const draftFor = value => ({
    baseline: draft?.baseline ?? baseline, mode, sizes: selectedSizes, entries, ...value,
  });
  function update(value) {
    setValidation("");
    setDraft(draftKey, draftFor(value));
  }

  const matrix = rows.map(color => {
    const isSource = color === unassigned;
    return {
      name: isSource ? "Unassigned stock" : color.name,
      id: color.id,
      cells: columns.map(size => {
        const key = cellKey(color.id, size);
        const current = saved.get(key);
        const proposed = !current && selectedSizes.includes(size) && (!isSource || (!named.length && !allocating));
        const editable = Boolean((current || proposed) && (!allocating || (!isSource && sourceStock(size) > 0)));
        const value = entries[key] ?? String(allocating ? 0 : current?.stock ?? 0);
        const valid = isVariantQuantity(value);
        return { key, size, current, proposed, editable, value, valid, quantity: editable && valid ? Number(value) : 0 };
      }),
    };
  });
  const assigned = new Map(columns.map((size, index) => [size, matrix.filter(row => row.id !== unassigned?.id)
    .reduce((sum, row) => sum + row.cells[index].quantity, 0)]));
  const excessive = allocating ? columns.filter(size => assigned.get(size) > sourceStock(size)) : [];
  const cellTotal = (row, cell) => {
    if (!allocating) return cell.editable ? cell.quantity : cell.current?.stock ?? 0;
    if (row.id === unassigned?.id) return (cell.current?.stock ?? 0) - assigned.get(cell.size);
    return (cell.current?.stock ?? 0) + cell.quantity;
  };
  const sizeTotals = columns.map((_, index) => matrix.reduce((sum, row) => sum + cellTotal(row, row.cells[index]), 0));
  const total = sizeTotals.reduce((sum, value) => sum + value, 0);
  const invalid = matrix.some(row => row.cells.some(cell =>
    cell.editable && (!cell.valid || cellTotal(row, cell) > MAX_VARIANT_STOCK)));
  const changes = matrix.flatMap(row => row.cells.flatMap(cell => {
    if (allocating && row.id === unassigned?.id) return [];
    const changed = cell.editable && (allocating ? cell.quantity > 0 : cell.quantity !== cell.current?.stock);
    return changed || cell.proposed ? [{ colorId: row.id, size: cell.size, quantity: cell.quantity }] : [];
  }));

  function changeMode(next) {
    if (next === mode) return;
    if (Object.keys(entries).length && !window.confirm("Switch inventory mode and clear the quantities entered in this draft?")) return;
    update({ mode: next, entries: {} });
  }

  function toggleSize(size) {
    if (selectedSizes.includes(size)) {
      // Clear only proposals. Saved rows remain visible and keep their identifiers.
      const keep = { ...entries };
      for (const color of colors) {
        const key = cellKey(color.id, size);
        if (!saved.has(key)) delete keep[key];
      }
      update({ sizes: selectedSizes.filter(value => value !== size), entries: keep });
    } else update({ sizes: [...selectedSizes, size] });
  }

  function submit(event) {
    event.preventDefault();
    if (stale || !changes.length) return;
    if (invalid || total > MAX_VARIANT_STOCK) {
      setValidation("Enter whole nonnegative quantities within the stock limit. Check the highlighted cells and the total.");
      return;
    }
    if (excessive.length) {
      setValidation(`The allocation exceeds unassigned stock for size ${excessive.join(", ")}. Reduce those quantities.`);
      return;
    }
    if (allocating && mismatch) {
      setValidation("Saved product stock differs from the size totals. Review and confirm the stock totals in Set stock before allocating.");
      return;
    }
    if (!allocating && total > product.stock && !window.confirm(
      `Add ${total - product.stock} units? Product stock will increase from ${product.stock} to ${total}.`,
    )) return;
    void run("Save inventory", () => productSizeApi.saveMatrix(product.id, {
      mode, baseline: draft?.baseline ?? baseline, changes,
    }), draftKey, !allocating);
  }

  return <form className="nx-inventory-matrix" aria-label="Variant inventory" onSubmit={submit} noValidate>
    <fieldset className="nx-matrix-modes" disabled={stale}>
      <legend>Inventory action</legend>
      <label><input type="radio" name={modeName} checked={allocating} onChange={() => changeMode("allocate")} disabled={!canAllocate} /> Allocate existing stock</label>
      <label><input type="radio" name={modeName} checked={!allocating} onChange={() => changeMode("stock")} /> Set stock</label>
    </fieldset>
    <p className="nx-editor-muted">{allocating
      ? "Enter how many units to move from Unassigned stock to each color for the same size."
      : "Enter the final quantity for each size and color. Higher quantities add stock. Use Allocate existing stock to move units to a color."}</p>
    <fieldset className="nx-matrix-size-options" disabled={stale}>
      <legend>Sizes for new combinations</legend>
      {PRODUCT_FORM_SIZES.map(size => <label key={size}>
        <input type="checkbox" checked={selectedSizes.includes(size)} onChange={() => toggleSize(size)} /> {size}
      </label>)}
    </fieldset>
    {stale && <p className="nx-editor-feedback" data-tone="warning" role="alert">Saved stock changed. Review the saved quantities and start a new inventory draft.</p>}
    <div className="nx-matrix-scroll" tabIndex={0} role="region" aria-label="Stock by color and size">
      <table className="nx-matrix-table">
        <thead><tr><th scope="col">Color</th>{columns.map(size => <th key={size} scope="col">{size}</th>)}<th scope="col">Total</th></tr></thead>
        <tbody>{matrix.map(row => <tr key={row.id}>
          <th scope="row">{row.name}</th>
          {row.cells.map(cell => {
            const projected = cellTotal(row, cell);
            const bad = !cell.valid || projected > MAX_VARIANT_STOCK || (allocating && excessive.includes(cell.size));
            const state = classifyStock(projected);
            return <td key={cell.key} className="nx-matrix-cell">
              {cell.editable ? <>
                <input type="number" inputMode="numeric" min="0" max={MAX_VARIANT_STOCK} step="1"
                  className="nx-admin-control" aria-label={`${row.name}, ${cell.size} ${allocating ? "to allocate" : "stock"}`}
                  aria-invalid={Boolean(entries[cell.key] !== undefined && bad)} value={cell.value} disabled={stale}
                  onChange={event => update({ entries: { ...entries, [cell.key]: event.target.value } })} />
                {allocating && <small>Saved {cell.current?.stock ?? 0}</small>}
                {!allocating && <small data-stock={state}>{cell.current ? stockStates[state][0] : "New"}</small>}
              </> : (cell.current || (allocating && row.id === unassigned?.id)) ? <>
                {projected}
                {allocating && row.id === unassigned?.id && <small>of {cell.current?.stock ?? 0} saved</small>}
              </> : <span aria-label="No variant">—</span>}
            </td>;
          })}
          <td>{row.cells.reduce((sum, cell) => sum + cellTotal(row, cell), 0)}</td>
        </tr>)}</tbody>
        <tfoot><tr><th scope="row">Size totals</th>{sizeTotals.map((value, index) => <td key={columns[index]}>{value}</td>)}<td>{total}</td></tr></tfoot>
      </table>
    </div>
    <p className="nx-editor-muted">Saved product stock: <strong>{product.stock}</strong> · After save: <strong>{invalid || excessive.length ? "Check quantities" : total}</strong></p>
    <div className="nx-matrix-actions">
      <button type="submit" className="nx-admin-button nx-admin-button--primary" disabled={stale || !changes.length}>Save inventory</button>
      {draft && <button className="nx-admin-button nx-editor-secondary" type="button" onClick={() => {
        setDraft(draftKey, undefined); setValidation("");
      }}>Discard inventory changes</button>}
    </div>
    {validation && <p className="nx-editor-field-error" role="alert">{validation}</p>}
  </form>;
}

import { useEffect, useId, useRef, useState } from "react";
import { productApi } from "../../../api/productApi";
import { productSizeApi } from "../../../api/productSizeApi";
import { compareSizes } from "../../../utils/productSizes";
import InventoryMatrix from "./InventoryMatrix";
import { COLOR_HEX, MAX_VARIANT_STOCK, UNSPECIFIED_COLOR, isVariantQuantity, isUnspecifiedVariant, variantLabel } from "../../../utils/productVariants";

const emptyColor = { name: "", hex: "" };
const emptyTransfer = { from: "", to: "", quantity: "" };
const transferLabel = row => isUnspecifiedVariant(row) ? `Unassigned stock · ${row.size}` : variantLabel(row);

const clothingColors = [
  ["White", "#FFFFFF"], ["Black", "#171717"], ["Grey", "#808080"], ["Beige", "#D6C3A5"],
  ["Brown", "#795548"], ["Red", "#C62828"], ["Burgundy", "#722F37"], ["Pink", "#E78FB3"],
  ["Orange", "#E87524"], ["Yellow", "#F0C343"], ["Green", "#387447"], ["Olive", "#757B3E"],
  ["Teal", "#167D7F"], ["Blue", "#3267B2"], ["Navy", "#233452"], ["Purple", "#745197"],
];

const nameIdentity = name => name.trim().normalize("NFKC").replace(/\s+/g, " ").toLowerCase();

function createColorKey(name, colors) {
  const base = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "color";
  const used = new Set([UNSPECIFIED_COLOR, ...colors.map(color => color.key)]);
  const fit = suffix => base.slice(0, 191 - suffix.length).replace(/-$/, "") + suffix;
  let key = fit("");
  for (let suffix = 2; used.has(key); suffix++) key = fit("-" + suffix);
  return key;
}

function ColorFields({ color, colors, context, close }) {
  const { product, drafts, setDraft, run } = context;
  const key = color ? "color-" + color.id : "new-color";
  const draft = drafts[key] ?? (color ? { name: color.name, hex: color.hex || "" } : emptyColor);
  const errorId = useId();
  const nameInput = useRef(null);
  const [nameEdited, setNameEdited] = useState(false);
  const [error, setError] = useState("");
  const label = color ? `Edit color ${color.name}` : "Add color";
  const hasSwatch = COLOR_HEX.test(draft.hex);
  const name = draft.name.trim();

  function validateName() {
    const identity = nameIdentity(name);
    if (!identity) return "Enter a color name.";
    if (color && identity === nameIdentity(color.name)) return "";
    if (identity === UNSPECIFIED_COLOR) return "Choose a different name. Unspecified is reserved for existing inventory.";
    if (colors.some(item => item.id !== color?.id && item.name && nameIdentity(item.name) === identity)) {
      return "This product already has a color with that name. Choose a different name.";
    }
    return "";
  }

  function update(values) {
    setError("");
    setDraft(key, { ...draft, ...values });
  }

  function submit(event) {
    event.preventDefault();
    const message = validateName();
    if (message) {
      setError(message);
      nameInput.current?.focus();
      return;
    }
    setError("");
    const values = { name, hex: hasSwatch ? draft.hex : null };
    void run(label, () => color ? productApi.updateColor(product.id, color.id, values)
      : productApi.createColor(product.id, { key: createColorKey(name, colors), ...values }), key).then(saved => { if (saved) close(); });
  }

  return <form className="nx-variant-form nx-color-form" aria-label={label} onSubmit={submit} noValidate>
    <h4>{label}</h4>
    <details className="nx-color-presets" open={!color}>
      <summary>Color palette</summary>
      <div className="nx-color-palette" role="group" aria-label="Predefined colors">
        {clothingColors.map(([preset, hex]) => <button key={preset} className="nx-admin-button nx-editor-secondary" type="button"
          aria-pressed={name === preset && draft.hex.toUpperCase() === hex} onClick={() => update({ name: preset, hex })}>
          <span className="nx-color-swatch" aria-hidden="true" style={{ backgroundColor: hex }} />{preset}
        </button>)}
      </div>
    </details>
    <div className="nx-color-fields">
      <label className="nx-color-name">Color name<input ref={nameInput} className="nx-admin-control" maxLength={191} required
        value={draft.name} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
        onChange={event => { setNameEdited(true); update({ name: event.target.value }); }}
        onBlur={() => { if (nameEdited) setError(validateName()); }} /></label>
      <div className="nx-color-custom">
        <label>Swatch (optional)<input type="color" className="nx-admin-control"
          value={hasSwatch ? draft.hex : clothingColors[1][1]} disabled={!hasSwatch}
          onChange={event => update({ hex: event.target.value })} /></label>
        <button className="nx-admin-button nx-editor-secondary" type="button"
          onClick={() => update({ hex: hasSwatch ? "" : clothingColors[1][1] })}>
          {hasSwatch ? "Remove swatch" : "Add swatch"}
        </button>
      </div>
      <button className="nx-admin-button nx-editor-secondary" type="submit">{color ? "Save color" : "Add color"}</button>
      <button className="nx-admin-button nx-editor-secondary" type="button" onClick={() => close()}>Close color editor</button>
    </div>
    {error && <p className="nx-editor-field-error" id={errorId} role="alert">{error}</p>}
  </form>;
}

function TransferStock({ variants, context }) {
  const { product, drafts, setDraft, run } = context;
  const key = "transfer";
  const { from, to, quantity } = drafts[key] ?? emptyTransfer;
  const source = variants.find(variant => String(variant.id) === from);
  const target = variants.find(variant => String(variant.id) === to);
  const valid = source && target && from !== to && isVariantQuantity(quantity) &&
    Number(quantity) > 0 && Number(quantity) <= source.stock && target.stock + Number(quantity) <= MAX_VARIANT_STOCK;
  const update = (field, value) => setDraft(key, { from, to, quantity, [field]: value });

  return <form className="nx-variant-form" aria-label="Transfer stock" onSubmit={event => {
    event.preventDefault();
    if (!valid || !window.confirm(`Transfer ${quantity} units from ${transferLabel(source)} to ${transferLabel(target)}?`)) return;
    void run("Transfer stock", () => productSizeApi.transferStock(product.id, {
      fromVariantId: source.id, toVariantId: target.id, quantity: Number(quantity),
    }), key, true);
  }}>
    <label>From variant<select className="nx-admin-control" value={from} required onChange={event => update("from", event.target.value)}>
      <option value="">Select source</option>
      {variants.map(row => <option key={row.id} value={row.id} disabled={String(row.id) === to || row.stock === 0}>{transferLabel(row)} ({row.stock})</option>)}
    </select></label>
    <label>To variant<select className="nx-admin-control" value={to} required onChange={event => update("to", event.target.value)}>
      <option value="">Select destination</option>
      {variants.map(row => <option key={row.id} value={row.id} disabled={String(row.id) === from}>{transferLabel(row)} ({row.stock})</option>)}
    </select></label>
    <label>Quantity<input type="number" className="nx-admin-control" min="1" max={source?.stock ?? MAX_VARIANT_STOCK}
      step="1" value={quantity} onChange={event => update("quantity", event.target.value)} /></label>
    <button type="submit" className="nx-admin-button nx-editor-secondary" disabled={!valid}>Transfer stock</button>
  </form>;
}

function ColorChips({ context, colors, named, disabled, manageMatrix }) {
  const { product, drafts, removeColor } = context;
  const [selectedId, setSelectedId] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const panelId = useId();
  const reasonId = useId();
  const actions = useRef(null);
  const chip = useRef(null);
  const add = useRef(null);
  const restore = useRef(null);
  const current = named.find(color => color.id === selectedId);
  const currentSizes = current ? (product.sizes ?? []).filter(row => row.colorId === current.id) : [];
  const hasStock = currentSizes.some(row => row.stock > 0);
  const hasPhotos = current && product.images?.some(image => image.colorId === current.id);
  const hasDraftCells = current && Object.keys(drafts["inventory-matrix"]?.entries ?? {})
    .some(key => key.startsWith(current.id + ":"));

  useEffect(() => {
    if (disabled || !restore.current) return;
    const target = restore.current;
    restore.current = null;
    (target.isConnected ? target : add.current)?.focus();
  }, [disabled, editorOpen, selectedId]);

  function close(target = chip.current) {
    restore.current = target;
    setEditorOpen(false);
    setSelectedId(null);
  }

  async function confirmRemoval() {
    const draftNote = hasDraftCells ? " Unsaved quantities for this color will be cleared." : "";
    if (window.confirm(`Remove ${current.name}? Any unused zero-stock sizes for this color will be removed.${draftNote}`) &&
        await removeColor(current)) close(add.current);
  }

  return <div className="nx-variant-section" onKeyDown={event => {
    if (event.key === "Escape" && selectedId !== null && !disabled) {
      event.stopPropagation();
      close();
    }
  }}>
    <h3>Product colors</h3>
    <div className="nx-color-chips" role="group" aria-label="Product colors">
      {named.map(color => <button key={color.id} type="button" className="nx-admin-button nx-editor-secondary"
        aria-expanded={selectedId === color.id} aria-controls={selectedId === color.id ? panelId : undefined}
        onClick={event => {
          if (selectedId === color.id) { close(event.currentTarget); return; }
          chip.current = event.currentTarget;
          setEditorOpen(false);
          setSelectedId(color.id);
          requestAnimationFrame(() => actions.current?.focus());
        }}>
        {COLOR_HEX.test(color.hex) && <span className="nx-color-swatch" aria-hidden="true" style={{ backgroundColor: color.hex }} />}
        {color.name}
      </button>)}
      <button ref={add} type="button" className="nx-admin-button nx-editor-secondary"
        aria-expanded={selectedId === "new"} aria-controls={selectedId === "new" ? panelId : undefined}
        onClick={event => {
          if (selectedId === "new") { close(event.currentTarget); return; }
          chip.current = event.currentTarget;
          setEditorOpen(true);
          setSelectedId("new");
        }}>Add color</button>
    </div>
    {(selectedId === "new" || current) && <div id={panelId} className="nx-color-actions">
      {current && <>
        <h4>{current.name}</h4>
        <div className="nx-matrix-actions">
          <button ref={actions} type="button" className="nx-admin-button nx-editor-secondary"
            aria-expanded={editorOpen} onClick={() => setEditorOpen(open => !open)}>Edit color</button>
{manageMatrix && <button type="button" className="nx-admin-button nx-editor-secondary" aria-disabled={Boolean(hasStock || hasPhotos)}
            aria-describedby={hasStock || hasPhotos ? reasonId : undefined}
            onClick={() => { if (!hasStock && !hasPhotos) void confirmRemoval(); }}>Remove color</button>}
        </div>
        {manageMatrix && (hasStock || hasPhotos) && <p className="nx-editor-muted" id={reasonId}>
          {hasStock && "This color still has stock. Move its stock or update its quantity before removing it."}
          {hasStock && hasPhotos && " "}
          {hasPhotos && "Reassign its photographs in Product media before removing it."}
        </p>}
      </>}
      {editorOpen && <ColorFields key={selectedId} color={current} colors={colors} context={context} close={close} />}
    </div>}
  </div>;
}

export default function ProductVariants({ context, disabled, notice, blocked, refresh, mismatch, manageMatrix = true }) {
  const { product } = context;
  const colors = product.colors ?? [];
  const named = colors.filter(color => color.key !== UNSPECIFIED_COLOR);
  const variants = [...(product.sizes ?? [])].sort((a, b) => a.colorId - b.colorId || compareSizes(a, b));
  const unassignedStock = variants.filter(isUnspecifiedVariant).reduce((total, row) => total + row.stock, 0);
  return <section className="nx-admin-panel nx-editor-panel" id="nx-editor-variants" aria-labelledby="nx-editor-variant-title">
    <h2 id="nx-editor-variant-title" className="nx-admin-section-title" tabIndex={-1}>Colors and variants</h2>
    {manageMatrix && named.length > 0 && unassignedStock > 0 && <p className="nx-editor-feedback" data-tone="warning">
      {unassignedStock} {unassignedStock === 1 ? "unit still has" : "units still have"} no assigned color.
      This stock keeps its size-only availability. Use Allocate existing stock to move it to named colors without adding units.
    </p>}
    {mismatch && <p className="nx-editor-feedback" data-tone="warning">The saved product stock differs from the size totals.</p>}
    {notice && <p className="nx-editor-feedback" data-tone={notice.tone} role={notice.tone === "error" ? "alert" : "status"}>{notice.text}</p>}
    {blocked && <button className="nx-admin-button nx-editor-secondary nx-variant-reload" type="button"
      disabled={disabled} onClick={refresh}>Reload saved inventory</button>}
    <fieldset className="nx-variant-workspace" disabled={disabled || blocked}>
      <ColorChips context={context} colors={colors} named={named} disabled={disabled || blocked} manageMatrix={manageMatrix} />
      {manageMatrix && <InventoryMatrix context={context} colors={colors} variants={variants} mismatch={mismatch} />}
      {manageMatrix && variants.length > 1 && <details className="nx-variant-section nx-advanced-transfers">
        <summary>Advanced stock transfers</summary>
        <TransferStock variants={variants} context={context} />
      </details>}
    </fieldset>
  </section>;
}

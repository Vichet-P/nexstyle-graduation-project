import { useId, useState } from "react";
import { productApi } from "../../../api/productApi";
import { configuredGuideSizes, GUIDE_TEMPLATES, isGuideMeasurement, MAX_GUIDE_NOTES } from "../../../utils/sizeGuide";

const draftKey = "size-guide";
const blankGuide = { enabled: false, template: "top", rows: [], notes: "" };
const measurementNumber = value => /^\d+(?:[.,]\d{1,2})?$/.test(String(value))
  ? Number(String(value).replace(",", ".")) : NaN;

export default function SizeGuideEditor({ product, drafts, setDraft, run, notice, disabled, blocked, refresh }) {
  const sizes = product ? configuredGuideSizes(product) : [];
  const draft = drafts[draftKey] ?? product?.sizeGuide ?? blankGuide;
  const fields = GUIDE_TEMPLATES[draft.template].fields;
  const bySize = new Map(draft.rows.map(row => [row.size, row.measurements]));
  const [error, setError] = useState("");
  const errorId = useId();
  const heading = useId();

  function change(update) {
    setError("");
    setDraft(draftKey, { ...draft, ...update });
  }

  function changeTemplate(template) {
    if (template === draft.template) return;
    if (draft.rows.some(row => Object.values(row.measurements).some(value => value !== "")) &&
        !window.confirm("Change template and clear the current measurements?")) return;
    change({ template, rows: [] });
  }

  function changeMeasurement(size, field, value) {
    const measurements = { ...bySize.get(size), [field]: value };
    change({ rows: [...draft.rows.filter(row => row.size !== size), { size, measurements }] });
  }

  function save(event) {
    event.preventDefault();
    if (!drafts[draftKey] || !product || disabled || blocked) return;
    const rows = sizes.flatMap(size => {
      const measurements = Object.fromEntries(fields.flatMap(([field]) => {
        const value = bySize.get(size)?.[field];
        return value === undefined || value === "" ? [] : [[field, measurementNumber(value)]];
      }));
      return Object.keys(measurements).length ? [{ size, measurements }] : [];
    });
    if (rows.some(row => Object.values(row.measurements).some(value => !isGuideMeasurement(value)))) {
      setError("Enter measurements greater than 0 and up to 300 cm, with at most two decimal places.");
      return;
    }
    if (draft.enabled && !rows.length) {
      setError("Enter at least one measurement before enabling the size guide.");
      return;
    }
    void run("Save size guide", () => productApi.updateSizeGuide(product.id, { ...draft, rows }), draftKey);
  }

  return <section className="nx-admin-panel nx-editor-panel nx-size-guide" aria-labelledby={heading}>
    <h2 className="nx-admin-section-title" id={heading}>Size guide</h2>
    {!product || !Object.hasOwn(product, "sizeGuide")
      ? <p className="nx-editor-muted">{product ? "Size guides are unavailable on the current backend." : "Save the product and its sizes before adding measurements."}</p>
      : <>
        {notice && <p className="nx-editor-feedback" data-tone={notice.tone} role={notice.tone === "error" ? "alert" : "status"}>{notice.text}</p>}
        {blocked && notice && <button className="nx-admin-button nx-editor-secondary" type="button" onClick={refresh} disabled={disabled}>Reload saved product</button>}
        <form aria-label="Product size guide" onSubmit={save} noValidate>
          <fieldset className="nx-size-guide-fields" disabled={disabled || blocked}>
            <label className="nx-editor-checkbox">
              <input type="checkbox" checked={draft.enabled} onChange={event => change({ enabled: event.target.checked })} />
              <span>Show size guide to shoppers</span>
            </label>
            <label className="nx-editor-field">Measurement template
              <select className="nx-admin-control" value={draft.template} onChange={event => changeTemplate(event.target.value)}>
                {Object.entries(GUIDE_TEMPLATES).map(([key, template]) => <option key={key} value={key}>{template.label}</option>)}
              </select>
            </label>
            <p className="nx-editor-muted">Enter flat garment measurements in centimetres. Leave any measurements you do not have blank. The same guide applies to every color.</p>
            {sizes.length ? <div className="nx-matrix-scroll" tabIndex={0} role="region" aria-label="Garment measurements in centimetres">
              <table className="nx-matrix-table">
                <thead><tr><th scope="col">Size</th>{fields.map(([key, label]) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
                <tbody>{sizes.map(size => <tr key={size}>
                  <th scope="row">{size}</th>
                  {fields.map(([field, label]) => {
                    const value = bySize.get(size)?.[field] ?? "";
                    const invalid = value !== "" && !isGuideMeasurement(measurementNumber(value));
                    return <td className="nx-matrix-cell" key={field}><input className="nx-admin-control" type="text" inputMode="decimal"
                      maxLength={12} value={value} aria-label={`${size} ${label} (cm)`}
                      aria-invalid={error && invalid ? true : undefined} aria-describedby={error && invalid ? errorId : undefined}
                      onChange={event => changeMeasurement(size, field, event.target.value)} /></td>;
                  })}
                </tr>)}</tbody>
              </table>
            </div> : <p className="nx-editor-muted">Save at least one size in inventory to add measurements.</p>}
            <label className="nx-editor-field">Fit or measuring notes (optional)
              <textarea className="nx-admin-control" rows={2} maxLength={MAX_GUIDE_NOTES} value={draft.notes}
                onChange={event => change({ notes: event.target.value })} />
            </label>
            {error && <p id={errorId} className="nx-editor-field-error" role="alert">{error}</p>}
            <div className="nx-matrix-actions">
              <button type="submit" className="nx-admin-button nx-admin-button--primary" disabled={!drafts[draftKey]}>Save size guide</button>
              {drafts[draftKey] && <button type="button" className="nx-admin-button nx-editor-secondary" onClick={() => {
                setError(""); setDraft(draftKey, undefined);
              }}>Discard guide changes</button>}
            </div>
          </fieldset>
        </form>
      </>}
  </section>;
}

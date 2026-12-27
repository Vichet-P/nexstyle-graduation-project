import { useId, useRef } from "react";
import { GUIDE_TEMPLATES, visibleSizeGuide } from "../../utils/sizeGuide";

export default function SizeGuideDialog({ product }) {
  const dialog = useRef(null);
  const trigger = useRef(null);
  const title = useId();
  const summary = useId();
  const guide = visibleSizeGuide(product);
  if (!guide) return null;

  return <>
    <button type="button" className="sf-text-link sf-size-guide-trigger" ref={trigger} aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}>Size guide</button>
    <dialog className="sf-size-guide" ref={dialog} aria-labelledby={title} aria-describedby={summary}
      onClose={() => trigger.current?.focus()}>
      <header>
        <h2 id={title}>Size guide</h2>
        <button type="button" className="sf-text-link" onClick={() => dialog.current?.close()}>Close</button>
      </header>
      <p id={summary}>{product.name}. Flat garment measurements in centimetres (cm).</p>
      <div className="sf-size-guide-table" tabIndex={0} role="region" aria-label="Garment measurements in centimetres">
        <table>
          <thead><tr><th scope="col">Size</th>{guide.fields.map(([field, label]) => <th scope="col" key={field}>{label}</th>)}</tr></thead>
          <tbody>{guide.rows.map(row => <tr key={row.size}>
            <th scope="row">{row.size}</th>
            {guide.fields.map(([field]) => <td key={field}>{row.measurements[field] ?? "—"}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <h3>How to measure</h3>
      <p>{GUIDE_TEMPLATES[guide.template].instructions}</p>
      {typeof guide.notes === "string" && guide.notes.trim() && <><h3>Fit and measuring notes</h3><p className="sf-size-guide-notes">{guide.notes}</p></>}
    </dialog>
  </>;
}

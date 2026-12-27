import { useEffect, useRef, useState } from "react";
import { FiArrowRight, FiImage, FiX } from "react-icons/fi";
import {
  buildContentPayload, contentDraft, isBanner, maxImageBytes, orderMax, orderMin,
  safePhotoUrl, sections, statuses, textLimit, validateContent,
} from "./homepageContentPresentation";

export function ContentPhoto({ src, alt = "" }) {
  const [failed, setFailed] = useState(null);

  return src && failed !== src ? (
    <img src={src} alt={alt} onError={() => setFailed(src)} />
  ) : (
    <span className="nx-home-photo-fallback" role="img" aria-label={src ? "Photograph unavailable" : "No photograph"}>
      <FiImage aria-hidden="true" />
    </span>
  );
}

function PreviewActions({ form }) {
  return (
    <div className="sf-actions">
      {form.ctaLink.trim() && form.ctaLabel.trim() && (
        <span className="sf-button">{form.ctaLabel}<FiArrowRight aria-hidden="true" /></span>
      )}
      {form.secondaryCtaLink.trim() && form.secondaryCtaLabel.trim() && (
        <span className="sf-button sf-button--secondary">{form.secondaryCtaLabel}</span>
      )}
    </div>
  );
}

function ContentPreview({ form, src }) {
  const banner = isBanner(form.section);
  const hero = form.section === "HERO";
  const category = form.section === "CATEGORY_CARD";
  const title = form.title.trim() || "Untitled content";
  const photo = src && <div className="sf-image"><ContentPhoto src={src} alt="" /></div>;

  return (
    <aside className="nx-home-preview" aria-labelledby="nx-home-preview-heading">
      <h3 id="nx-home-preview-heading">Unsaved preview</h3>
      <p>Preview of this block. View Store opens the saved homepage.</p>
      <div className="storefront nx-home-preview-frame">
        {banner ? (
          <div className={hero ? "sf-hero" : "sf-promotion"} data-photo={Boolean(src)}>
            {!hero && photo}
            <div className={hero ? "sf-hero-copy" : "sf-promotion-copy"}>
              {form.eyebrow.trim() && <p className="sf-eyebrow">{form.eyebrow}</p>}
              <h4 className={hero ? "sf-display" : "sf-heading"}>{title}</h4>
              {form.description.trim() && <p className="sf-description">{form.description}</p>}
              <PreviewActions form={form} />
            </div>
            {hero && photo}
          </div>
        ) : category ? (
          <div className={`sf-category-card${!src ? " sf-category-card--text" : ""}`}>
            {photo}
            <div className="sf-card-caption"><h4>{title}</h4><FiArrowRight aria-hidden="true" /></div>
            {form.description.trim() && <p>{form.description}</p>}
            <span className="sf-card-action">{form.ctaLabel.trim() || "Explore category"}</span>
          </div>
        ) : (
          <div className="sf-collection-card">
            {photo}
            <div className="sf-collection-copy">
              {form.eyebrow.trim() && <p className="sf-eyebrow">{form.eyebrow}</p>}
              <h3>{title}</h3>
              {form.description.trim() && <p>{form.description}</p>}
              {form.ctaLink.trim() && (
                <span className="sf-text-link">{form.ctaLabel.trim() || "Explore collection"}<FiArrowRight aria-hidden="true" /></span>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function Field({ field, label, required, error, children }) {
  return (
    <div className="nx-home-field">
      <label htmlFor={`nx-home-${field}`}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {children}
      {error && <p className="nx-home-field-error" id={`nx-home-error-${field}`}>{error}</p>}
    </div>
  );
}

export default function HomepageContentEditor({ content, trigger, fallback, stage, onClose, onSave }) {
  const panelRef = useRef(null);
  const [initial] = useState(() => contentDraft(content));
  const [form, setForm] = useState(initial);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [fileError, setFileError] = useState("");
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState("");
  const saving = Boolean(stage);
  const banner = isBanner(form.section);
  const category = form.section === "CATEGORY_CARD";
  const imageSrc = file ? preview : safePhotoUrl(form.imageUrl);

  useEffect(() => {
    const dialog = panelRef.current;
    const previousScroll = document.body.style.overflow;
    const fallbackElement = fallback.current;
    dialog.showModal();
    dialog.querySelector("#nx-home-title")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousScroll;
      if (trigger?.isConnected && !trigger.disabled) trigger.focus();
      else if (fallbackElement?.isConnected) fallbackElement.focus();
    };
  }, [fallback, trigger]);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) setPreview(url); });
    return () => { cancelled = true; URL.revokeObjectURL(url); };
  }, [file]);

  useEffect(() => {
    if (saving || !feedback) return;
    const first = Object.keys(errors).find((field) => errors[field]);
    const target = first ? `#nx-home-${first}` : "[data-save-feedback]";
    panelRef.current?.querySelector(target)?.focus();
  }, [errors, feedback, saving]);

  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFeedback("");
  }

  function props(field) {
    return {
      id: `nx-home-${field}`, className: "nx-admin-control", value: form[field],
      "aria-invalid": errors[field] ? true : undefined,
      "aria-describedby": errors[field] ? `nx-home-error-${field}` : undefined,
      onChange: (event) => change(field, event.target.value),
    };
  }

  function selectPhoto(event) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (!selected) return;
    if (!/\.(jpe?g|png|webp)$/i.test(selected.name) || !selected.size || selected.size > maxImageBytes) {
      setFileError("Choose a JPEG, PNG or WebP photograph no larger than 5 MB.");
      return;
    }
    setFeedback("");
    setFileError("");
    setPreview("");
    setFile(selected);
  }

  function clearSelectedPhoto() {
    setFile(null);
    setPreview("");
    setFileError("");
    setFeedback("");
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const payload = buildContentPayload(form, initial, content);
    const next = validateContent(form, payload);
    setErrors(next);
    if (Object.keys(next).length) {
      setFeedback("Check the highlighted fields and try again.");
      return;
    }
    setFeedback("");
    const failure = await onSave(payload, file);
    if (failure) {
      setErrors(failure.fields ?? {});
      setFeedback(failure.message);
    }
  }

  return (
    <dialog ref={panelRef} className="nx-home-dialog" aria-labelledby="nx-home-editor-heading"
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
      <header className="nx-home-dialog-header">
        <h2 id="nx-home-editor-heading">{content ? "Edit Homepage Content" : "Add Homepage Content"}</h2>
        <button type="button" className="nx-admin-icon-button nx-home-icon" aria-label="Close content editor"
          disabled={saving} onClick={onClose}><FiX aria-hidden="true" /></button>
      </header>
      <div className="nx-home-dialog-body">
        <form id="nx-home-editor" onSubmit={submit} aria-busy={saving || undefined}>
          {feedback && <p className="nx-home-notice" data-tone="error" role="alert" tabIndex={-1} data-save-feedback>{feedback}</p>}
          {saving && <p className="nx-home-notice" role="status">{stage}</p>}
          <fieldset className="nx-home-fields" disabled={saving} aria-label="Content fields">
            <div className="nx-home-grid">
              <Field field="section" label="Content type" error={errors.section}>
                <select {...props("section")}>
                  {Object.entries(sections).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
              <Field field="title" label="Title" required error={errors.title}>
                <input {...props("title")} required maxLength={textLimit} />
              </Field>
            </div>
            {!category && <Field field="eyebrow" label="Eyebrow"><input {...props("eyebrow")} maxLength={textLimit} /></Field>}
            <Field field="description" label="Description"><textarea {...props("description")} rows={2} /></Field>

            <section>
              <h3>Photograph</h3>
              <div className="nx-home-upload">
                <label className="nx-admin-button nx-home-secondary nx-home-file">
                  <FiImage aria-hidden="true" /> Choose photograph
                  <input className="sr-only" aria-label="Choose photograph" aria-describedby="nx-home-image-help"
                    type="file" accept=".jpg,.jpeg,.png,.webp" onChange={selectPhoto} />
                </label>
                <p className="nx-home-muted" id="nx-home-image-help">One JPEG, PNG or WebP, up to 5 MB. Uploads when you save.</p>
              </div>
              {fileError && <p className="nx-home-field-error" role="alert">{fileError}</p>}
              {imageSrc && (
                <div className="nx-home-photo-row">
                  <div className="nx-home-thumb"><ContentPhoto src={imageSrc} alt={file ? "Selected photograph" : "Saved photograph"} /></div>
                  <div>
                    <p>{file ? file.name : "Saved photograph"}</p>
                    <button type="button" className="nx-admin-button nx-home-secondary"
                      onClick={file ? clearSelectedPhoto : () => { change("imageUrl", ""); setFileError(""); }}>
                      {file ? "Clear selection" : "Remove photograph"}
                    </button>
                  </div>
                </div>
              )}
            </section>

            <section>
              <h3>{banner ? "Buttons and destinations" : "Card destination"}</h3>
              <div className="nx-home-grid">
                <Field field="ctaLabel" label={banner ? "Button label" : "Link label"}>
                  <input {...props("ctaLabel")} maxLength={textLimit} />
                </Field>
                <Field field="ctaLink" label={category ? "Category destination" : "Destination"}>
                  <input {...props("ctaLink")} placeholder={category ? "/products?category=…" : "/products"} />
                </Field>
                {banner && <>
                  <Field field="secondaryCtaLabel" label="Secondary button label">
                    <input {...props("secondaryCtaLabel")} maxLength={textLimit} />
                  </Field>
                  <Field field="secondaryCtaLink" label="Secondary destination">
                    <input {...props("secondaryCtaLink")} placeholder="/sale" />
                  </Field>
                </>}
              </div>
            </section>

            <section>
              <h3>Publication and display order</h3>
              <div className="nx-home-grid">
                <Field field="status" label="Publication status" error={errors.status}>
                  <select {...props("status")}>
                    {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </Field>
                <Field field="displayOrder" label="Display order" error={errors.displayOrder}>
                  <input {...props("displayOrder")} type="number" step="1" min={orderMin} max={orderMax} />
                </Field>
              </div>
              <p className="nx-home-muted">Lower numbers display first. Only the first eligible Hero is shown.</p>
              <label className="nx-home-toggle">
                <input type="checkbox" checked={form.isActive} onChange={(event) => change("isActive", event.target.checked)} />
                <span>Enabled</span>
              </label>
              <p className="nx-home-muted">The store shows published, enabled blocks within their schedule. Schedule times use Vietnam time (UTC+7).</p>
              <div className="nx-home-grid">
                <Field field="startAt" label="Starts" error={errors.startAt}><input {...props("startAt")} type="datetime-local" /></Field>
                <Field field="endAt" label="Ends" error={errors.endAt}><input {...props("endAt")} type="datetime-local" /></Field>
              </div>
            </section>
          </fieldset>
        </form>
        <ContentPreview form={form} src={imageSrc} />
      </div>
      <footer className="nx-home-dialog-footer">
        <button type="button" className="nx-admin-button nx-home-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="nx-admin-button nx-admin-button--primary" form="nx-home-editor" disabled={saving}>
          {stage || (content ? "Save Changes" : "Create Content")}
        </button>
      </footer>
    </dialog>
  );
}

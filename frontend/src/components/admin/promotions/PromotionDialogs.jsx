import { useEffect, useRef, useState } from "react";
import { FiX } from "react-icons/fi";
import { promoApi } from "../../../api/promoApi";
import { orderDate } from "../../../utils/orderPresentation";
import {
  discountLabels, fieldMessages, maxUsage, promoDraft, promoPayload, usageLimit, validatePromoDraft,
} from "./promotionPresentation";

function PromotionDialog({ title, trigger, onClose, busy, children, footer }) {
  const dialog = useRef(null);

  useEffect(() => {
    const panel = dialog.current;
    const scroll = document.body.style.overflow;
    panel.showModal();
    (panel.querySelector("#nx-promo-code") ?? panel.querySelector("[data-initial-focus]"))?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      panel.close();
      document.body.style.overflow = scroll;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [trigger]);

  return (
    <dialog className="nx-promo-dialog" aria-labelledby="nx-promo-title" ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}>
      <header className="nx-promo-dialog-header">
        <h2 id="nx-promo-title">{title}</h2>
        <button type="button" className="nx-admin-icon-button nx-promo-icon" data-initial-focus
          aria-label="Close promotion dialog" disabled={busy} onClick={onClose}>
          <FiX aria-hidden="true" />
        </button>
      </header>
      <div className="nx-promo-dialog-body">{children}</div>
      {footer && <footer className="nx-promo-dialog-footer">{footer}</footer>}
    </dialog>
  );
}

function Field({ label, field, hint, error, required, children }) {
  return (
    <div className="nx-promo-field">
      <label htmlFor={`nx-promo-${field}`}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {children}
      {(error || hint) && (
        <p className={error ? "nx-promo-field-error" : "nx-promo-muted"} id={`nx-promo-${field}-hint`}>{error || hint}</p>
      )}
    </div>
  );
}

export function PromotionEditor({ promo, trigger, onClose, onSave, saving }) {
  const [initial] = useState(() => promoDraft(promo));
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const formRef = useRef(null);
  const freeShipping = form.discountType === "FREE_SHIPPING";
  const percent = form.discountType === "PERCENT";

  function inputProps(field, hint = false) {
    return {
      id: `nx-promo-${field}`,
      className: "nx-admin-control",
      value: form[field],
      "aria-invalid": errors[field] ? true : undefined,
      "aria-describedby": errors[field] || hint ? `nx-promo-${field}-hint` : undefined,
      onChange: (event) => {
        const value = event.target.value;
        setForm((previous) => ({ ...previous, [field]: value }));
        setErrors((previous) => ({ ...previous, [field]: undefined }));
      },
    };
  }

  useEffect(() => {
    if (saving || !formError) return;
    const firstField = Object.keys(errors).find((field) => errors[field]);
    if (firstField) formRef.current?.querySelector(`#nx-promo-${firstField}`)?.focus();
  }, [errors, formError, saving]);

  function showErrors(next, message) {
    setErrors(next);
    setFormError(message || "Check the highlighted fields and try again.");
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const next = validatePromoDraft(form);
    const payload = promoPayload(form, initial, promo);
    if (Date.parse(payload.startDate) >= Date.parse(payload.endDate)) {
      next.endDate = fieldMessages.endDate;
    }

    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }

    setFormError("");
    const result = await onSave(payload);
    if (result) showErrors(result.fields ?? {}, result.message);
  }

  return (
    <PromotionDialog title={promo ? "Edit Promotion" : "Create Promotion"}
      trigger={trigger} onClose={onClose} busy={saving}
      footer={<>
        <button type="button" className="nx-admin-button nx-promo-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" form="nx-promotion-editor" disabled={saving}
          className="nx-admin-button nx-admin-button--primary">
          {saving ? "Saving…" : promo ? "Save Changes" : "Create Promotion"}
        </button>
      </>}>
      <form id="nx-promotion-editor" ref={formRef} onSubmit={submit} aria-busy={saving || undefined}>
        {formError && <p className="nx-promo-notice" data-tone="error" role="alert">{formError}</p>}
        <fieldset className="nx-promo-fields" disabled={saving} aria-label="Promotion fields">
          <Field field="code" label="Promotion code" required error={errors.code}>
            <input {...inputProps("code")} required autoComplete="off" autoCapitalize="characters" />
          </Field>

          <section>
            <h3>Discount and eligibility</h3>
            <div className="nx-promo-form-grid">
              <Field field="discountType" label="Discount type" error={errors.discountType}>
                <select {...inputProps("discountType")}>
                  {Object.entries(discountLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
              {freeShipping ? (
                <p className="nx-promo-muted nx-promo-free-hint">Free shipping has no fixed discount value.</p>
              ) : (
                <Field field="discountValue" label={percent ? "Discount (%)" : "Discount amount (VND)"} required error={errors.discountValue}>
                  <input {...inputProps("discountValue")} required type="number" inputMode={percent ? "decimal" : "numeric"}
                    min={percent ? "0.000001" : "1"} max={percent ? "100" : Number.MAX_SAFE_INTEGER} step={percent ? "any" : "1"} />
                </Field>
              )}
              <Field field="minimumOrderAmount" label="Minimum order (VND)" error={errors.minimumOrderAmount}>
                <input {...inputProps("minimumOrderAmount")} type="number" min="0" step="1" inputMode="numeric" placeholder="0" max={Number.MAX_SAFE_INTEGER} />
              </Field>
              <Field field="usageLimit" label="Usage limit" hint="Blank means unlimited." error={errors.usageLimit}>
                <input {...inputProps("usageLimit", true)} type="number" inputMode="numeric" min="1" step="1" max={maxUsage} />
              </Field>
            </div>
          </section>

          <section>
            <h3>Schedule</h3>
            <p className="nx-promo-muted" id="nx-promo-schedule-hint">Schedule times use Vietnam time (UTC+7).</p>
            <div className="nx-promo-form-grid">
              <Field field="startDate" label="Starts" required error={errors.startDate}>
                <input {...inputProps("startDate")} aria-describedby={errors.startDate ? "nx-promo-startDate-hint nx-promo-schedule-hint" : "nx-promo-schedule-hint"}
                  type="datetime-local" required />
              </Field>
              <Field field="endDate" label="Ends" required error={errors.endDate}>
                <input {...inputProps("endDate")} aria-describedby={errors.endDate ? "nx-promo-endDate-hint nx-promo-schedule-hint" : "nx-promo-schedule-hint"}
                  type="datetime-local" required />
              </Field>
            </div>
          </section>

          <label className="nx-promo-toggle">
            <input type="checkbox" checked={form.isActive}
              onChange={(event) => {
                const value = event.target.checked;
                setForm((previous) => ({ ...previous, isActive: value }));
              }} />
            <span>Enabled</span>
          </label>
        </fieldset>
      </form>
    </PromotionDialog>
  );
}

export function PromotionUsage({ promo, trigger, onClose }) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let ignore = false;
    promoApi.getPromoDetail(promo.id).then((data) => {
      if (ignore) return;
      if (!data?.success || !data.promo) throw new Error("Invalid usage response");
      setResult({ revision, data: data.promo });
    }).catch((error) => {
      if (ignore) return;
      setResult({ revision, error: error.response?.data?.message === "Promo code not found."
        ? "Promotion not found." : "Could not load promotion usage." });
    });
    return () => { ignore = true; };
  }, [promo.id, revision]);

  const loading = result?.revision !== revision;
  const item = result?.data;

  return (
    <PromotionDialog title={`Usage for ${promo.code}`} trigger={trigger} onClose={onClose}
      footer={<button type="button" className="nx-admin-button nx-promo-secondary" onClick={onClose}>Close</button>}>
      {loading ? <p className="nx-promo-notice" role="status">Loading promotion usage…</p> : result?.error ? (
        <div className="nx-promo-notice" data-tone="error">
          <p role="alert">{result.error}</p>
          <button type="button" className="nx-admin-button nx-promo-secondary" onClick={() => setRevision((value) => value + 1)}>Retry</button>
        </div>
      ) : item ? (
        <>
          <dl className="nx-promo-usage-facts">
            <div><dt>Recorded usage</dt><dd>{item.usageCount ?? "Not recorded"}</dd></div>
            <div><dt>Usage limit</dt><dd>{usageLimit(item) ?? "Unlimited"}</dd></div>
            <div><dt>Linked orders</dt><dd>{item._count?.orders ?? "Not recorded"}</dd></div>
            <div><dt>Created</dt><dd>{orderDate(item.createdAt)}</dd></div>
          </dl>
          <p className="nx-promo-muted">Recorded usage can include checkout reservations. Linked orders are a separate count.</p>
        </>
      ) : null}
    </PromotionDialog>
  );
}

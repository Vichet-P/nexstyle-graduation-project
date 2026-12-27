import { useEffect, useRef, useState } from "react";
import { FiX } from "react-icons/fi";
import { discountLabels, normalizeDiscountType } from "../promotions/promotionPresentation";

import { maxPoints, validateRewardDraft } from "./rewardPresentation";

function Field({ field, label, required, error, children }) {
  return (
    <div className="nx-rewards-field">
      <label htmlFor={`nx-reward-${field}`}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {children}
      {error && <p className="nx-rewards-field-error" id={`nx-reward-${field}-error`}>{error}</p>}
    </div>
  );
}

export default function RewardEditor({ reward, trigger, fallbackFocus, saving, onClose, onSave }) {
  const dialog = useRef(null);
  const [form, setForm] = useState(() => ({
    name: reward?.name ?? reward?.title ?? "",
    code: reward?.code ?? "",
    requiredPoints: reward?.requiredPoints ?? reward?.points ?? "",
    discountType: normalizeDiscountType(reward?.discountType) || "FIXED_AMOUNT",
    discountValue: reward?.discountValue ?? "",
    isActive: reward?.isActive ?? true,
  }));
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState("");
  const percent = form.discountType === "PERCENT";
  const freeShipping = form.discountType === "FREE_SHIPPING";

  useEffect(() => {
    const panel = dialog.current;
    const scroll = document.body.style.overflow;
    const fallback = fallbackFocus.current;
    panel.showModal();
    panel.querySelector("#nx-reward-name")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      panel.close();
      document.body.style.overflow = scroll;
      if (trigger?.isConnected && !trigger.disabled) trigger.focus();
      else if (fallback?.isConnected) fallback.focus();
    };
  }, [fallbackFocus, trigger]);

  useEffect(() => {
    if (saving || !feedback) return;
    const first = Object.keys(errors).find((field) => errors[field]);
    const focus = first
      ? dialog.current?.querySelector(`#nx-reward-${first}`)
      : dialog.current?.querySelector("[role=alert]");
    focus?.focus();
  }, [errors, feedback, saving]);

  function fieldProps(field) {
    return {
      id: `nx-reward-${field}`,
      className: "nx-admin-control",
      value: form[field],
      "aria-invalid": errors[field] ? true : undefined,
      "aria-describedby": errors[field] ? `nx-reward-${field}-error` : undefined,
      onChange: (event) => {
        const value = event.target.value;
        setForm((current) => ({ ...current, [field]: value }));
        setErrors((current) => ({ ...current, [field]: undefined }));
        setFeedback("");
      },
    };
  }

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const draft = {
      name: form.name.trim(),
      code: form.code.trim(),
      requiredPoints: Number(form.requiredPoints),
      discountType: form.discountType,
      discountValue: freeShipping ? 0 : Number(form.discountValue),
      isActive: form.isActive,
    };
    const next = validateRewardDraft(draft);
    if (Object.keys(next).length) {
      setErrors(next);
      setFeedback("Check the highlighted fields and try again.");
      return;
    }
    setFeedback("");
    setErrors({});
    const error = await onSave(draft);
    if (error) {
      setErrors(error.fields);
      setFeedback(error.message);
    }
  }

  return (
    <dialog className="nx-rewards-dialog" aria-labelledby="nx-rewards-editor-title" ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}>
      <header className="nx-rewards-dialog-header">
        <h2 id="nx-rewards-editor-title">{reward ? "Edit Reward Tier" : "Create Reward Tier"}</h2>
        <button type="button" className="nx-admin-icon-button nx-rewards-icon"
          aria-label="Close reward editor" disabled={saving} onClick={onClose}><FiX aria-hidden="true" /></button>
      </header>
      <form id="nx-reward-editor" className="nx-rewards-dialog-body" onSubmit={submit} aria-busy={saving || undefined}>
        {feedback && <p className="nx-rewards-notice" data-tone="error" role="alert" tabIndex={-1}>{feedback}</p>}
        <fieldset className="nx-rewards-fields" disabled={saving} aria-label="Reward tier fields">
          <div className="nx-rewards-form-grid">
            <Field field="name" label="Reward name" required error={errors.name}>
              <input {...fieldProps("name")} required />
            </Field>
            <Field field="code" label="Reward code" required error={errors.code}>
              <input {...fieldProps("code")} required autoComplete="off" autoCapitalize="characters" />
            </Field>
          </div>
          <section>
            <h3>Redemption terms</h3>
            <div className="nx-rewards-form-grid">
              <Field field="requiredPoints" label="Required points" required error={errors.requiredPoints}>
                <input {...fieldProps("requiredPoints")} type="number" min="1" max={maxPoints} step="1" inputMode="numeric" required />
              </Field>
              <Field field="discountType" label="Discount type" error={errors.discountType}>
                <select {...fieldProps("discountType")}>
                  {Object.entries(discountLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                </select>
              </Field>
              {freeShipping ? <p className="nx-rewards-muted">Free shipping has no fixed discount amount.</p> : (
                <Field field="discountValue" label={percent ? "Discount (%)" : "Discount amount (VND)"} required error={errors.discountValue}>
                  <input {...fieldProps("discountValue")} type="number" inputMode={percent ? "decimal" : "numeric"}
                    min={percent ? "0.000001" : "1"} max={percent ? "100" : Number.MAX_SAFE_INTEGER}
                    step={percent ? "any" : "1"} required />
                </Field>
              )}
            </div>
          </section>
          <label className="nx-rewards-toggle">
            <input type="checkbox" checked={form.isActive}
              onChange={(event) => {
                const value = event.target.checked;
                setForm((current) => ({ ...current, isActive: value }));
              }} />
            <span>Enabled</span>
          </label>
        </fieldset>
      </form>
      <footer className="nx-rewards-dialog-footer">
        <button type="button" className="nx-admin-button nx-rewards-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="nx-admin-button nx-admin-button--primary" form="nx-reward-editor" disabled={saving}>
          {saving ? "Saving…" : reward ? "Save Changes" : "Create Reward Tier"}
        </button>
      </footer>
    </dialog>
  );
}

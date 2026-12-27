import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const MIN_PASSWORD_LENGTH = 6;
const titles = {
  create: "Add staff account",
  edit: "Edit staff account",
  password: "Reset staff password",
  enable: "Enable staff account?",
  disable: "Disable staff account?",
};
const submitText = {
  create: "Create account",
  edit: "Save changes",
  password: "Reset password",
  enable: "Enable account",
  disable: "Disable account",
};

function PasswordField({ id, label, value, onChange, error, hint }) {
  const [shown, setShown] = useState(false);
  const description = [hint && id + "-hint", error && id + "-error"].filter(Boolean).join(" ");
  return <div className="ast-field">
    <label htmlFor={id}>{label}</label>
    <div className="ast-password">
      <input id={id} name={id} className="nx-admin-control" type={shown ? "text" : "password"}
        autoComplete="new-password" value={value} required minLength={MIN_PASSWORD_LENGTH}
        aria-invalid={Boolean(error)} aria-describedby={description || undefined}
        onChange={event => onChange(event.target.value)} />
      <button type="button" className="nx-admin-button ast-secondary ast-icon" aria-controls={id}
        aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>
        {shown ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </div>
    {hint && <p id={id + "-hint"} className="ast-muted">{hint}</p>}
    {error && <p id={id + "-error"} className="ast-field-error" role="alert">{error}</p>}
  </div>;
}

export default function StaffAccountDialog({ action, pending, blocked, save, refresh, dismiss }) {
  const { kind, target } = action;
  const dialog = useRef(null);
  const submitLock = useRef(false);
  const [form, setForm] = useState(() => ({
    name: target?.name || "",
    email: target?.email || "",
    phone: target?.phone || "",
    role: target?.role || "STAFF",
    password: "",
    confirmPassword: "",
  }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [requestError, setRequestError] = useState("");
  const [passwordVersion, setPasswordVersion] = useState(0);
  const editingProfile = kind === "create" || kind === "edit";
  const statusAction = kind === "enable" || kind === "disable";

  useEffect(() => {
    const panel = dialog.current;
    panel.showModal();
    return () => panel.close();
  }, []);

  const descriptions = {
    create: "Set up a staff or administrator account with an initial password.",
    edit: "Update this staff member’s contact details and account role.",
    password: "Set a replacement password. The account will need to sign in again.",
    enable: "The account can sign in again with the access allowed by its role and permissions.",
    disable: "The account will be blocked from signing in and accessing protected areas.",
  };

  function update(field, value) {
    setForm(previous => ({ ...previous, [field]: value }));
    setFieldErrors(previous => ({ ...previous, [field]: "", ...(field === "password" ? { confirmPassword: "" } : {}) }));
    setRequestError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (submitLock.current || pending || blocked) return;

    const errors = {};
    if (editingProfile && !form.name.trim()) errors.name = "Enter a full name.";
    if ((kind === "create" || kind === "password") && form.password.length < MIN_PASSWORD_LENGTH) {
      errors.password = "Use a password with at least 6 characters.";
    }
    if (kind === "password" && form.password !== form.confirmPassword) {
      errors.confirmPassword = "The passwords must match.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    const profile = { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), role: form.role };
    const payload = kind === "create" ? { ...profile, password: form.password }
      : kind === "edit" ? profile
        : kind === "password" ? { newPassword: form.password } : undefined;
    submitLock.current = true;
    setRequestError("");
    try {
      const result = await save(kind, target, payload);
      if (!result) return;
      if (result.success) {
        dismiss();
      } else {
        if (kind === "create" || kind === "password") {
          setForm(previous => ({ ...previous, password: "", confirmPassword: "" }));
          setPasswordVersion(previous => previous + 1);
        }
        setRequestError(result.message);
      }
    } finally {
      submitLock.current = false;
    }
  }

  return <dialog className="ast-dialog" ref={dialog} aria-labelledby="ast-dialog-title" aria-describedby="ast-dialog-description"
    onCancel={event => { event.preventDefault(); if (!pending && !submitLock.current) dismiss(); }}>
    <h2 className="nx-admin-section-title" id="ast-dialog-title">{titles[kind]}</h2>
    <p className="ast-muted" id="ast-dialog-description">{descriptions[kind]}</p>
    {target && <p className="ast-target">{target.name} <span className="ast-muted">· ID {target.id} · {target.email}</span></p>}

    <form className="ast-form" onSubmit={submit}>
      {!statusAction && <fieldset className="ast-fields" disabled={Boolean(pending)}>
        {editingProfile && <>
          <div className="ast-field">
            <label htmlFor="ast-name">Full name</label>
            <input id="ast-name" className="nx-admin-control" autoComplete="section-staff name" required autoFocus
              value={form.name} aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? "ast-name-error" : undefined}
              onChange={event => update("name", event.target.value)} />
            {fieldErrors.name && <p id="ast-name-error" className="ast-field-error" role="alert">{fieldErrors.name}</p>}
          </div>
          <label className="ast-field">Email address
            <input className="nx-admin-control" type="email" autoComplete="section-staff email" required
              value={form.email} onChange={event => update("email", event.target.value)} />
          </label>
          <div className="ast-form-grid">
            <label className="ast-field"><span>Phone <span className="ast-muted">(optional)</span></span>
              <input className="nx-admin-control" type="tel" autoComplete="section-staff tel"
                value={form.phone} onChange={event => update("phone", event.target.value)} />
            </label>
            <label className="ast-field">Account role
              <select className="nx-admin-control" value={form.role} onChange={event => update("role", event.target.value)}>
                <option value="STAFF">Staff</option>
                <option value="ADMIN">Administrator</option>
              </select>
            </label>
          </div>
          {form.role === "ADMIN" && <p className="ast-muted">This role grants access to the administrator workspace.</p>}
        </>}
        {(kind === "create" || kind === "password") && <PasswordField key={passwordVersion}
          id="ast-password" label={kind === "create" ? "Initial password" : "New password"}
          hint="Use at least 6 characters." value={form.password} error={fieldErrors.password}
          onChange={value => update("password", value)} />}
        {kind === "password" && <PasswordField key={`confirm-${passwordVersion}`} id="ast-confirm-password"
          label="Confirm password" value={form.confirmPassword} error={fieldErrors.confirmPassword}
          onChange={value => update("confirmPassword", value)} />}
      </fieldset>}

      {requestError && <p className="ast-feedback ast-feedback--error" role="alert">{requestError}</p>}
      <div className="nx-admin-toolbar ast-dialog-actions">
        <button type="button" className="nx-admin-button ast-secondary" autoFocus={statusAction} disabled={Boolean(pending)}
          onClick={dismiss}>Cancel</button>
        {blocked && <button type="button" className="nx-admin-button ast-secondary" disabled={Boolean(pending)}
          onClick={() => void refresh()}>Refresh directory</button>}
        <button type="submit" className={`nx-admin-button nx-admin-button--primary${kind === "disable" ? " ast-danger" : ""}`}
          disabled={Boolean(pending || blocked)}>
          {pending === kind ? "Saving…" : submitText[kind]}
        </button>
      </div>
    </form>
  </dialog>;
}

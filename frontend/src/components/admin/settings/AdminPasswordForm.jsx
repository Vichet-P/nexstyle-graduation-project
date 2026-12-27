import { useRef, useState } from "react";
import { Link } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import axiosClient from "../../../api/axiosClient";

const emptyPasswords = { currentPassword: "", newPassword: "", confirmNewPassword: "" };
const fieldLabels = {
  currentPassword: "Current password",
  newPassword: "New password",
  confirmNewPassword: "Confirm new password",
};
const fieldErrors = {
  currentPassword: "Enter your current password, up to 72 bytes.",
  newPassword: "Use at least 6 characters and no more than 72 bytes.",
  confirmNewPassword: "The new passwords must match.",
};
const authReturn = { from: { pathname: "/admin/settings" } };
const encoder = new TextEncoder();
const bytes = value => encoder.encode(value).length;

function checkPasswords({ currentPassword, newPassword, confirmNewPassword }) {
  const errors = {};
  if (!currentPassword || bytes(currentPassword) > 72) errors.currentPassword = fieldErrors.currentPassword;
  if (newPassword.length < 6 || bytes(newPassword) > 72) errors.newPassword = fieldErrors.newPassword;
  if (!confirmNewPassword || newPassword !== confirmNewPassword) errors.confirmNewPassword = fieldErrors.confirmNewPassword;
  return errors;
}

function requestFailure(error) {
  const status = error.response?.status;
  const data = error.response?.data;
  if (status === 422) {
    const errors = Object.fromEntries(
      Object.keys(fieldErrors).filter(key => data?.errors?.[key]).map(key => [key, fieldErrors[key]]),
    );
    return { errors, text: "The password change was rejected. Review the fields and re-enter your passwords." };
  }
  if (status === 400 && data?.message === "Current password is incorrect.") {
    return { errors: { currentPassword: "Current password is incorrect." }, text: "The password change was rejected." };
  }
  if (status === 400 && data?.message === "New password must be different from your current password.") {
    return { errors: { newPassword: "Choose a different password from your current one." }, text: "The password change was rejected." };
  }
  if (status === 401 || status === 403) {
    return { text: "Your session could not authorize the change.", signIn: true };
  }
  if (!status || status >= 500) {
    return { text: "The password change could not be confirmed. Check which password works before trying again.", signIn: true };
  }
  return { text: "The password change was rejected. Re-enter your passwords to try again." };
}

function PasswordField({ name, value, shown, error, change, toggle }) {
  const id = `aset-${name}`;
  const label = fieldLabels[name];
  return (
    <div className="aset-field">
      <label htmlFor={id}>{label}</label>
      <div className="aset-password">
        <input id={id} name={name} className="nx-admin-control" type={shown ? "text" : "password"}
          autoComplete={name === "currentPassword" ? "current-password" : "new-password"}
          required value={value} aria-invalid={Boolean(error)}
          aria-describedby={[name === "newPassword" && "aset-password-requirements", error && id + "-error"].filter(Boolean).join(" ") || undefined}
          onChange={event => change(name, event.target.value)} />
        <button className="nx-admin-button aset-visibility" type="button" aria-controls={id}
          aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`} onClick={() => toggle(name)}>
          {shown ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
      {error && <p className="aset-field-error" id={id + "-error"}>{error}</p>}
    </div>
  );
}

export default function AdminPasswordForm() {
  const [passwords, setPasswords] = useState(emptyPasswords);
  const [shown, setShown] = useState({});
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [pending, setPending] = useState(false);
  const [changed, setChanged] = useState(false);
  const lock = useRef(false);

  function change(name, value) {
    setPasswords(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: "", ...(name === "newPassword" ? { confirmNewPassword: "" } : {}) }));
    setFeedback(null);
  }

  function toggle(name) {
    setShown(previous => ({ ...previous, [name]: !previous[name] }));
  }

  async function submit(event) {
    event.preventDefault();
    if (lock.current || changed) return;
    const validation = checkPasswords(passwords);
    setErrors(validation);
    if (Object.keys(validation).length) {
      setFeedback({ text: "Review the highlighted password fields." });
      event.currentTarget.elements.namedItem(Object.keys(validation)[0])?.focus();
      return;
    }

    lock.current = true;
    setPending(true);
    setShown({});
    setFeedback(null);
    try {
      const { data } = await axiosClient.patch("/password/change", passwords);
      if (data?.success !== true) throw new Error("Unconfirmed password change");
      setChanged(true);
    } catch (error) {
      const failure = requestFailure(error);
      setErrors(failure.errors ?? {});
      setFeedback(failure);
    } finally {
      setPasswords(emptyPasswords);
      setPending(false);
      lock.current = false;
    }
  }

  return (
    <section className="nx-admin-panel aset-panel" aria-labelledby="aset-security-title">
      <div>
        <h2 className="nx-admin-section-title" id="aset-security-title">Change password</h2>
        <p className="aset-muted">Changing your password requires you to sign in again.</p>
      </div>

      {changed ? <div className="aset-notice aset-notice--success" role="status">
        <p>Password updated. Sign in again with your new password.</p>
        <Link className="aset-signin" to="/login" state={authReturn} ref={element => { element?.focus(); }}>Go to sign in</Link>
      </div> : <form className="aset-form" onSubmit={submit} noValidate aria-busy={pending}>
        <fieldset disabled={pending} className="aset-fields">
          {Object.keys(fieldLabels).map(name => <PasswordField key={name} name={name} value={passwords[name]}
            shown={shown[name]} error={errors[name]} change={change} toggle={toggle} />)}
        </fieldset>
        <p className="aset-muted" id="aset-password-requirements">Use at least 6 characters and no more than 72 bytes for the new password.</p>
        {feedback && <div className="aset-notice aset-notice--error" role="alert">
          <p>{feedback.text}</p>
          {feedback.signIn && <Link className="aset-signin" to="/login" state={authReturn}>Go to sign in</Link>}
        </div>}
        <button className="nx-admin-button nx-admin-button--primary aset-submit" type="submit"
          disabled={pending || !Object.values(passwords).some(Boolean)}>
          {pending ? "Updating password…" : "Update password"}
        </button>
      </form>}
    </section>
  );
}

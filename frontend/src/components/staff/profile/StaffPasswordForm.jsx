import { useRef, useState } from "react";
import { Link } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import { clearSession } from "../../../api/axiosClient";
import { accessDenied } from "./useStaffProfile";

const labels = { currentPassword: "Current password", newPassword: "New password", confirmNewPassword: "Confirm new password" };
const empty = { currentPassword: "", newPassword: "", confirmNewPassword: "" };
const messages = {
  currentPassword: "Enter your current password, up to 72 bytes.",
  newPassword: "Use at least 6 characters and no more than 72 bytes.",
  confirmNewPassword: "The new passwords must match.",
};
const authReturn = { from: { pathname: "/staff/profile" } };
const encoder = new TextEncoder();

function validate({ currentPassword, newPassword, confirmNewPassword }) {
  const errors = {};
  if (!currentPassword || encoder.encode(currentPassword).length > 72) errors.currentPassword = messages.currentPassword;
  if (newPassword.length < 6 || encoder.encode(newPassword).length > 72) errors.newPassword = messages.newPassword;
  if (!confirmNewPassword || newPassword !== confirmNewPassword) errors.confirmNewPassword = messages.confirmNewPassword;
  return errors;
}

export default function StaffPasswordForm({ workspace }) {
  const { pending, changePassword, passwordChanged } = workspace;
  const [passwords, setPasswords] = useState(empty);
  const [shown, setShown] = useState({});
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const lock = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (lock.current || pending || passwordChanged) return;
    const validation = validate(passwords);
    setErrors(validation);
    if (Object.keys(validation).length) {
      setFeedback({ text: "Review the highlighted password fields." });
      event.currentTarget.elements.namedItem(Object.keys(validation)[0])?.focus();
      return;
    }

    lock.current = true;
    setShown({});
    setFeedback(null);
    try {
      await changePassword(passwords);
    } catch (error) {
      if (accessDenied(error)) return;
      const { status, data } = error.response ?? {};
      if (status === 400 && data?.message === "Current password is incorrect.") {
        setErrors({ currentPassword: "Current password is incorrect." });
      } else if (status === 400 && data?.message === "New password must be different from your current password.") {
        setErrors({ newPassword: "Choose a different password from your current one." });
      } else if (status === 422) {
        setErrors(Object.fromEntries(Object.keys(messages).filter(key => data?.errors?.[key]).map(key => [key, messages[key]])));
      }
      setFeedback(!status || status >= 500
        ? { text: "The password change could not be confirmed. Check which password works before trying again.", signIn: true }
        : { text: "The password change was rejected. Re-enter your passwords to try again." });
    } finally {
      setPasswords(empty);
      lock.current = false;
    }
  }

  return <section className="stp-panel" aria-labelledby="stp-security">
    <header><h2 id="stp-security">Account security</h2>
      <p className="stp-muted">You’ll need to sign in again after changing your password.</p></header>
    {passwordChanged ? <div className="stp-notice stp-success" role="status">
      <p>Password updated. Sign in again with your new password.</p>
      <Link className="nxs-action" to="/login" state={authReturn} onClick={clearSession}
        ref={element => { element?.focus(); }}>Go to sign in</Link>
    </div> : <form className="stp-form" aria-label="Change password" onSubmit={submit} noValidate aria-busy={pending === "password"}>
      <fieldset className="stp-fields" disabled={Boolean(pending)}>
        <legend className="sr-only">Password details</legend>
        {Object.entries(labels).map(([name, label]) => {
          const id = `stp-${name}`;
          return <div className={name === "currentPassword" ? "stp-field stp-current" : "stp-field"} key={name}>
            <label htmlFor={id}>{label}</label>
            <div className="stp-password-control">
              <input id={id} name={name} className="stp-control" type={shown[name] ? "text" : "password"}
                autoComplete={name === "currentPassword" ? "current-password" : "new-password"}
                aria-invalid={Boolean(errors[name])} required value={passwords[name]}
                aria-describedby={[name === "newPassword" && "stp-password-rules", errors[name] && id + "-error"].filter(Boolean).join(" ") || undefined}
                onChange={event => {
                  const value = event.target.value;
                  setPasswords(previous => ({ ...previous, [name]: value }));
                  setErrors(previous => ({ ...previous, [name]: "", ...(name === "newPassword" ? { confirmNewPassword: "" } : {}) }));
                  setFeedback(null);
                }} />
              <button className="nxs-action stp-visibility" type="button" aria-controls={id}
                aria-label={`${shown[name] ? "Hide" : "Show"} ${label.toLowerCase()}`}
                onClick={() => setShown(previous => ({ ...previous, [name]: !previous[name] }))}>
                {shown[name] ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            </div>
            {errors[name] && <p id={id + "-error"} className="stp-error-text">{errors[name]}</p>}
          </div>;
        })}
      </fieldset>
      <p className="stp-muted" id="stp-password-rules">Use at least 6 characters and no more than 72 bytes for the new password.</p>
      {feedback && <div className="stp-notice stp-error" role="alert">
        <p>{feedback.text}</p>
        {feedback.signIn && <Link className="nxs-action" to="/login" state={authReturn}>Go to sign in</Link>}
      </div>}
      <button className="nxs-action stp-primary" type="submit" disabled={Boolean(pending) || !Object.values(passwords).some(Boolean)}>
        {pending === "password" ? "Updating password…" : "Update password"}
      </button>
    </form>}
  </section>;
}

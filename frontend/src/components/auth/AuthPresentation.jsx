import { useId, useState } from "react";
import { Link } from "react-router";
import { FiArrowLeft, FiEye, FiEyeOff, FiLoader } from "react-icons/fi";

export function AuthLayout({ title, description, headingRef, children, footer }) {
  return (
    <section className="sf-auth" aria-labelledby="auth-heading">
      <div className="sf-container sf-auth-frame">
        <div className="sf-auth-content">
          <Link to="/" className="sf-text-link sf-auth-back"><FiArrowLeft aria-hidden="true" />Back to Store</Link>
          <header className="sf-auth-heading">
            <p className="sf-eyebrow">NexStyle account</p>
            <h1 id="auth-heading" ref={headingRef} tabIndex={-1}>{title}</h1>
            <p>{description}</p>
          </header>
          {children}
          {footer && <p className="sf-auth-footer">{footer}</p>}
        </div>
        <div className="sf-auth-editorial" aria-hidden="true">
          <span>NexStyle</span>
          <p>Your style. Your perspective.</p>
        </div>
      </div>
    </section>
  );
}

export function AuthField({ label, hint, password = false, ...props }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const field = <input {...props} id={id} className="sf-form-control" aria-describedby={hint ? id + "-hint" : undefined}
    type={password ? (visible ? "text" : "password") : props.type} />;
  return (
    <div className="sf-auth-field">
      <label htmlFor={id}>{label}</label>
      {password ? (
        <div className="sf-auth-password">
          {field}
          <button type="button" aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
            aria-controls={id} onClick={() => setVisible(value => !value)}>
            {visible ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
          </button>
        </div>
      ) : field}
      {hint && <p id={id + "-hint"}>{hint}</p>}
    </div>
  );
}

export function AuthFeedback({ feedback }) {
  if (!feedback) return null;
  return <p className={`sf-auth-feedback${feedback.error ? " is-error" : ""}`} role={feedback.error ? "alert" : "status"}>
    {feedback.message}
  </p>;
}

export function AuthSubmit({ pending, busyLabel, children }) {
  return <button type="submit" disabled={Boolean(pending)} className="sf-button sf-auth-submit">
    {pending && <FiLoader className="sf-auth-spinner" aria-hidden="true" />}{pending ? busyLabel : children}
  </button>;
}

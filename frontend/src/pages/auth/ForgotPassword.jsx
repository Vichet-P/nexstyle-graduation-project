import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { AuthLayout, AuthField, AuthFeedback, AuthSubmit } from "../../components/auth/AuthPresentation";
import { codeField, digitsOnly, passwordHint, recoveryNotice, useAuthForm } from "./useAuthForm";
import { passwordApi } from "../../api/passwordApi";

const headings = ["Reset your password", "Verify your code", "Create a new password"];

export default function ForgotPassword() {
  const navigate = useNavigate();
  const heading = useRef(null);
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const { pending, feedback, setFeedback, submit, checkPasswords } = useAuthForm();

  useEffect(() => {
    if (step > 1) heading.current?.focus();
  }, [step]);

  const normalizedEmail = email.trim().toLowerCase();
  const requestCode = event => {
    event?.preventDefault();
    const resend = step === 2;
    submit(resend ? "resend" : "request", async () => {
      await passwordApi.requestReset(normalizedEmail);
      setCode("");
      setFeedback({ message: recoveryNotice });
      setStep(2);
    }, resend ? "Could not resend the code. Please try again." : "Could not request a code. Please try again.");
  };

  const verify = event => {
    event.preventDefault();
    submit("verify", async () => {
      await passwordApi.verifyCode({ email: normalizedEmail, code });
      setStep(3);
    }, "Could not verify the code. Please try again.");
  };

  const reset = event => {
    event.preventDefault();
    if (pending || !checkPasswords(newPassword, confirmNewPassword)) return;
    submit("reset", async () => {
      await passwordApi.resetPassword({ email: normalizedEmail, code, newPassword, confirmNewPassword });
      toast.success("Password reset successfully.");
      navigate("/login");
    }, "Could not reset your password. Please try again.");
  };

  const goBack = () => {
    setFeedback(null);
    if (step === 2) setCode("");
    if (step === 3) {
      setNewPassword("");
      setConfirmNewPassword("");
    }
    setStep(current => current - 1);
  };

  const descriptions = [
    "Enter your account email to request a verification code.",
    "Check your inbox and enter the six-digit code.",
    "Choose a new password for your NexStyle account.",
  ];

  return (
    <AuthLayout title={headings[step - 1]} description={descriptions[step - 1]} headingRef={heading}
      footer={<Link to="/login" className="sf-text-link">Back to Sign In</Link>}>
      <ol className="sf-auth-steps" aria-label="Password recovery steps">
        {["Email", "Code", "Password"].map((label, index) => (
          <li key={label} aria-current={step === index + 1 ? "step" : undefined}>{label}</li>
        ))}
      </ol>

      {step === 1 && <form className="sf-auth-form" onSubmit={requestCode} aria-busy={Boolean(pending)}>
        <AuthField label="Email address" name="email" type="email" autoComplete="email" required
          value={email} readOnly={Boolean(pending)} onChange={event => setEmail(event.target.value)} />
        <AuthFeedback feedback={feedback} />
        <AuthSubmit pending={pending} busyLabel="Sending…">Send verification code</AuthSubmit>
      </form>}

      {step === 2 && <form className="sf-auth-form" onSubmit={verify} aria-busy={Boolean(pending)}>
        <input type="hidden" name="email" autoComplete="username" value={normalizedEmail} />
        <AuthField label="Verification code" {...codeField} value={code}
          readOnly={Boolean(pending)} onChange={event => setCode(digitsOnly(event.target.value))} />
        <AuthFeedback feedback={feedback} />
        <AuthSubmit pending={pending} busyLabel={pending === "resend" ? "Resending…" : "Verifying…"}>Verify code</AuthSubmit>
        <div className="sf-auth-options">
          <button type="button" className="sf-text-link" onClick={() => requestCode()} disabled={Boolean(pending)}>Resend code</button>
          <button type="button" className="sf-text-link" onClick={goBack} disabled={Boolean(pending)}>Change email</button>
        </div>
      </form>}

      {step === 3 && <form className="sf-auth-form" onSubmit={reset} aria-busy={Boolean(pending)}>
        <input type="hidden" name="email" autoComplete="username" value={normalizedEmail} />
        <AuthField label="New password" name="newPassword" password autoComplete="new-password" required hint={passwordHint}
          value={newPassword} readOnly={Boolean(pending)} onChange={event => setNewPassword(event.target.value)} />
        <AuthField label="Confirm new password" name="confirmNewPassword" password autoComplete="new-password" required
          value={confirmNewPassword} readOnly={Boolean(pending)} onChange={event => setConfirmNewPassword(event.target.value)} />
        <AuthFeedback feedback={feedback} />
        <AuthSubmit pending={pending} busyLabel="Resetting…">Reset password</AuthSubmit>
        <button type="button" className="sf-text-link" onClick={goBack} disabled={Boolean(pending)}>Back to verification code</button>
      </form>}
    </AuthLayout>
  );
}

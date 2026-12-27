import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { AuthLayout, AuthField, AuthFeedback, AuthSubmit } from "../../components/auth/AuthPresentation";
import { codeField, digitsOnly, passwordHint, useAuthForm } from "./useAuthForm";
import { passwordApi } from "../../api/passwordApi";

export default function ResetPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({
    email: location.state?.email || "",
    code: location.state?.code || "",
    newPassword: "",
    confirmNewPassword: "",
  });
  const { pending, feedback, submit, checkPasswords } = useAuthForm();
  const change = event => {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: name === "code" ? digitsOnly(value) : value }));
  };

  const onSubmit = event => {
    event.preventDefault();
    if (pending || !checkPasswords(form.newPassword, form.confirmNewPassword)) return;
    submit("reset", async () => {
      await passwordApi.resetPassword(form);
      toast.success("Password reset successfully.");
      navigate("/login", { replace: true });
    }, "Could not reset your password. Please try again.");
  };

  return (
    <AuthLayout title="Create a new password" description="Use your verification code to set a new password."
      footer={<Link to="/login" className="sf-text-link">Back to Sign In</Link>}>
      <form className="sf-auth-form" onSubmit={onSubmit} aria-busy={Boolean(pending)}>
        <AuthField label="Email" name="email" type="email" autoComplete="username" required
          value={form.email} readOnly={Boolean(pending)} onChange={change} />
        <AuthField label="Verification code" {...codeField} value={form.code}
          readOnly={Boolean(pending)} onChange={change} />
        <AuthField label="New password" name="newPassword" password autoComplete="new-password" required
          hint={passwordHint} value={form.newPassword} readOnly={Boolean(pending)} onChange={change} />
        <AuthField label="Confirm new password" name="confirmNewPassword" password autoComplete="new-password" required
          value={form.confirmNewPassword} readOnly={Boolean(pending)} onChange={change} />
        <AuthFeedback feedback={feedback} />
        <AuthSubmit pending={pending} busyLabel="Resetting…">Reset password</AuthSubmit>
      </form>
    </AuthLayout>
  );
}

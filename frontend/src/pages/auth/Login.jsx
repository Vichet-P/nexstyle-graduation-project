import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { useAuth } from "../../hooks";
import { AuthLayout, AuthField, AuthFeedback, AuthSubmit } from "../../components/auth/AuthPresentation";
import { useAuthForm } from "./useAuthForm";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const { pending, feedback, submit } = useAuthForm();
  const change = event => {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
  };

  const onSubmit = event => {
    event.preventDefault();
    submit("login", async () => {
      const user = await login(form);
      const redirectTo = location.state?.from?.pathname ||
        (user?.role === "ADMIN" ? "/admin" : user?.role === "STAFF" ? "/staff" : "/");
      toast.success("Login successful.");
      navigate(redirectTo, { replace: true });
    }, "Sign in failed. Please try again.");
  };

  return (
    <AuthLayout title="Welcome back" description="Sign in to your NexStyle account."
      footer={<>New to NexStyle? <Link to="/register" className="sf-text-link">Create an account</Link></>}>
      <form className="sf-auth-form" onSubmit={onSubmit} aria-busy={Boolean(pending)}>
        <AuthField label="Email" name="email" type="email" autoComplete="username" required
          value={form.email} onChange={change} readOnly={Boolean(pending)} />
        <AuthField label="Password" name="password" password autoComplete="current-password" required
          value={form.password} onChange={change} readOnly={Boolean(pending)} />
        <Link to="/forgot-password" className="sf-text-link sf-auth-form-link">Forgot password?</Link>
        <AuthFeedback feedback={feedback} />
        <AuthSubmit pending={pending} busyLabel="Signing in…">Sign In</AuthSubmit>
      </form>
    </AuthLayout>
  );
}

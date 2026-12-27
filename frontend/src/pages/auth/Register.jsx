import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { useAuth } from "../../hooks";
import { AuthLayout, AuthField, AuthFeedback, AuthSubmit } from "../../components/auth/AuthPresentation";
import { passwordHint, useAuthForm } from "./useAuthForm";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const { pending, feedback, submit, checkPasswords } = useAuthForm();
  const change = event => {
    const { name, value } = event.target;
    setForm(current => ({ ...current, [name]: value }));
  };

  const onSubmit = event => {
    event.preventDefault();
    if (pending || !checkPasswords(form.password, form.confirmPassword)) return;
    submit("register", async () => {
      await register(form);
      toast.success("Account created successfully.");
      navigate("/", { replace: true });
    }, "Registration failed. Please try again.");
  };

  const fields = [
    { label: "Full name", name: "name", autoComplete: "name" },
    { label: "Email", name: "email", type: "email", autoComplete: "email" },
    { label: "Password", name: "password", password: true, autoComplete: "new-password", hint: passwordHint },
    { label: "Confirm password", name: "confirmPassword", password: true, autoComplete: "new-password" },
  ];

  return (
    <AuthLayout title="Create your account" description="Join NexStyle to save favorites and keep track of your orders."
      footer={<>Already have an account? <Link to="/login" className="sf-text-link">Sign in</Link></>}>
      <form className="sf-auth-form" onSubmit={onSubmit} aria-busy={Boolean(pending)}>
        {fields.map(field => <AuthField key={field.name} {...field} required value={form[field.name]}
          readOnly={Boolean(pending)} onChange={change} />)}
        <AuthFeedback feedback={feedback} />
        <AuthSubmit pending={pending} busyLabel="Creating account…">Create Account</AuthSubmit>
      </form>
    </AuthLayout>
  );
}

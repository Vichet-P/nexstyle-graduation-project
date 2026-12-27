import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { AuthLayout, AuthField, AuthFeedback, AuthSubmit } from "../../components/auth/AuthPresentation";
import { codeField, digitsOnly, useAuthForm } from "./useAuthForm";
import { passwordApi } from "../../api/passwordApi";

export default function VerifyCode() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || "");
  const [code, setCode] = useState("");
  const { pending, feedback, submit } = useAuthForm();

  const onSubmit = event => {
    event.preventDefault();
    submit("verify", async () => {
      await passwordApi.verifyCode({ email, code });
      toast.success("Code verified.");
      navigate("/reset-password", { state: { email, code } });
    }, "Could not verify the code. Please try again.");
  };

  return (
    <AuthLayout title="Verify your code" description="Enter your email and the six-digit verification code."
      footer={<>Need another code? <Link to="/forgot-password" className="sf-text-link">Request a new code</Link></>}>
      <form className="sf-auth-form" onSubmit={onSubmit} aria-busy={Boolean(pending)}>
        <AuthField label="Email" name="email" type="email" autoComplete="email" required
          value={email} readOnly={Boolean(pending)} onChange={event => setEmail(event.target.value)} />
        <AuthField label="Verification code" {...codeField} value={code}
          readOnly={Boolean(pending)} onChange={event => setCode(digitsOnly(event.target.value))} />
        <AuthFeedback feedback={feedback} />
        <AuthSubmit pending={pending} busyLabel="Verifying…">Verify code</AuthSubmit>
      </form>
    </AuthLayout>
  );
}

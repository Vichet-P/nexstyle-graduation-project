import { useRef, useState } from "react";

export const passwordHint = "Use at least 8 characters with an uppercase letter, a lowercase letter, and a number.";
export const recoveryNotice = "If an account exists for this email, a verification code will be sent.";
export const digitsOnly = value => value.replace(/\D/g, "").slice(0, 6);
export const codeField = { name: "code", inputMode: "numeric", autoComplete: "one-time-code",
  maxLength: 6, pattern: "[0-9]{6}", title: "Enter the six-digit code.", required: true };

const approvedMessages = new Map([
  ["Invalid email or password", "Invalid email or password."],
  ["This account is disabled.", "This account is disabled."],
  ["An account with this email already exists.", "An account with this email already exists."],
  ["Invalid or expired verification code.", "Invalid or expired verification code. Request a new code if needed."],
  ["New password must be different from your current password.", "New password must be different from your current password."],
]);

function authError(error, fallback) {
  const { status, data } = error.response || {};
  if (status === 429) return "Too many attempts. Please try again later.";
  if (status === 422) {
    const errors = data?.errors;
    if (errors?.name) return "Enter your full name.";
    if (errors?.email) return "Enter a valid email address.";
    if (errors?.code) return "Enter the six-digit verification code.";
    if (errors?.confirmPassword || errors?.confirmNewPassword) return "Passwords do not match.";
    if (errors?.newPassword || errors?.password) {
      return fallback.startsWith("Sign in") ? "Enter a valid password." : passwordHint + " The limit is 72 bytes.";
    }
  }
  return approvedMessages.get(data?.message) || approvedMessages.get(data?.errors?.email) || fallback;
}

export function useAuthForm() {
  const lock = useRef(false);
  const [pending, setPending] = useState("");
  const [feedback, setFeedback] = useState(null);

  const submit = async (activity, action, fallback) => {
    if (lock.current) return;
    lock.current = true;
    setPending(activity);
    setFeedback(null);
    try {
      await action();
    } catch (error) {
      setFeedback({ error: true, message: authError(error, fallback) });
    } finally {
      lock.current = false;
      setPending("");
    }
  };

  const checkPasswords = (password, confirmation) => {
    if (password !== confirmation) {
      setFeedback({ error: true, message: "Passwords do not match." });
      return false;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password) || new TextEncoder().encode(password).length > 72) {
      setFeedback({ error: true, message: passwordHint + " The limit is 72 bytes." });
      return false;
    }
    return true;
  };

  return { pending, feedback, setFeedback, submit, checkPasswords };
}

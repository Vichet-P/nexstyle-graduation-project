const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const codeRegex = /^\d{6}$/;
// Minimum 8 characters, at least 1 uppercase, 1 lowercase, and 1 number
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

export const validateEmailInput = (email) => {
  const errors = {};

  if (typeof email !== "string" || email.length > 254 || !emailRegex.test(email.trim())) {
    errors.email = "A valid email address is required.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

export const validateVerifyCodeInput = (email, code) => {
  const errors = {};

  if (typeof email !== "string" || email.length > 254 || !emailRegex.test(email.trim())) {
    errors.email = "A valid email address is required.";
  }

  if (!codeRegex.test(String(code))) {
    errors.code = "Verification code must be 6 digits.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

export const validateResetPasswordInput = (
  email,
  code,
  newPassword,
  confirmNewPassword,
) => {
  const errors = {};

  // 1. Validate Email
  if (typeof email !== "string" || email.length > 254 || !emailRegex.test(email.trim())) {
    errors.email = "A valid email address is required.";
  }

  // 2. Validate Code
  if (!codeRegex.test(String(code))) {
    errors.code = "Verification code must be 6 digits.";
  }

  // 3. Validate Password Complexity
  if (typeof newPassword !== "string" || Buffer.byteLength(newPassword) > 72 || !passwordRegex.test(newPassword)) {
    errors.newPassword =
      "Password must be at least 8 characters long, containing at least one uppercase letter, one lowercase letter, and one number.";
  }

  // 4. Validate Password Match
  if (newPassword !== confirmNewPassword) {
    errors.confirmNewPassword = "Passwords do not match.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

export const validateChangePasswordInput = ({
  currentPassword,
  newPassword,
  confirmNewPassword,
}) => {
  const errors = {};

  if (typeof currentPassword !== "string" || !currentPassword || Buffer.byteLength(currentPassword) > 72) {
    errors.currentPassword = "Current password is required.";
  }

  if (typeof newPassword !== "string" || Buffer.byteLength(newPassword) > 72 || newPassword.length < 6) {
    errors.newPassword = "New password must be at least 6 characters.";
  }

  if (newPassword !== confirmNewPassword) {
    errors.confirmNewPassword = "Confirm password must match new password.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

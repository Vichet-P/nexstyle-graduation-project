import {
  requestPasswordResetService,
  verifyResetCodeService,
  resetPasswordService,
  changePasswordService,
} from "../services/password.service.js";
import {
  validateEmailInput,
  validateVerifyCodeInput,
  validateResetPasswordInput,
  validateChangePasswordInput,
} from "../utils/password.validation.js";

const handleControllerError = (res, error) => {
  // Never log exception objects from credential-bearing database operations.

  const messages = {
    USER_NOT_FOUND: "Invalid or expired verification code.",
    INVALID_CODE: "Invalid or expired verification code.",
    CODE_EXPIRED: "Invalid or expired verification code.",
    SAME_PASSWORD: "New password must be different from your current password.",
    INVALID_CURRENT_PASSWORD: "Current password is incorrect.",
  };

  if (messages[error.message]) {
    return res.status(400).json({
      success: false,
      message: messages[error.message],
    });
  }

  return res.status(500).json({
    success: false,
    message: "An internal server error occurred.",
  });
};

let pendingDeliveries = 0;
export const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body || {};
    const { valid, errors } = validateEmailInput(email);

    if (!valid) return res.status(422).json({ success: false, errors });

    if (pendingDeliveries >= 20) return res.status(503).json({ success: false, message: "Please try again shortly." });
    pendingDeliveries++;
    // Respond before account lookup and SMTP work: no account-dependent response/timing.
    setImmediate(() => requestPasswordResetService(email).catch(() => {
      console.error("[Password reset] Delivery unavailable");
    }).finally(() => { pendingDeliveries--; }));

    return res.status(200).json({
      success: true,
      message: "If an account exists for this email, a verification code will be sent.",
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

export const verifyResetCode = async (req, res) => {
  try {
    const { email, code } = req.body || {};
    const { valid, errors } = validateVerifyCodeInput(email, code);

    if (!valid) return res.status(422).json({ success: false, errors });

    await verifyResetCodeService(email, code);

    return res.status(200).json({ success: true, message: "Code verified." });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// Updated Controller to handle confirmNewPassword
export const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword, confirmNewPassword } = req.body || {};

    // Pass the new confirm variable into the validator
    const { valid, errors } = validateResetPasswordInput(
      email,
      code,
      newPassword,
      confirmNewPassword,
    );

    if (!valid) return res.status(422).json({ success: false, errors });

    // The service layer stays the same, it only needs the validated newPassword
    await resetPasswordService(email, code, newPassword);

    return res.status(200).json({
      success: true,
      message: "Password reset successfully.",
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body || {};

    const { valid, errors } = validateChangePasswordInput({
      currentPassword,
      newPassword,
      confirmNewPassword,
    });

    if (!valid) return res.status(422).json({ success: false, errors });

    await changePasswordService(req.user.id, currentPassword, newPassword);

    return res.status(200).json({
      success: true,
      message: "Password changed successfully.",
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

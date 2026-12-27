export const isValidEmail = (email) => {
  if (!email || typeof email !== "string") {
    return false;
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim().toLowerCase());
};

export const isValidPassword = (password) => {
  return typeof password === "string" && Buffer.byteLength(password) <= 72 && /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password);
};

export const sanitizeString = (input) => {
  return input.trim().replace(/\s+/g, " ");
};

export const validateRegisterInput = ({
  name,
  email,
  password,
  confirmPassword,
}) => {
  const errors = {};

  if (typeof name !== "string" || name.trim().length < 2) errors.name = "Name is required";

  if (!isValidEmail(email)) errors.email = "Invalid email";

  if (!isValidPassword(password))
    errors.password = "Password must contain uppercase, lowercase and number";

  if (password !== confirmPassword)
    errors.confirmPassword = "Passwords do not match";

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

export const validateLoginInput = ({ email, password }) => {
  const errors = {};

  if (!isValidEmail(email)) errors.email = "Invalid email";

  if (typeof password !== "string" || !password || Buffer.byteLength(password) > 72) errors.password = "Password is required";

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

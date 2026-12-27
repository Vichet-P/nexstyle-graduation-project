export const validateProfileInput = (data) => {
  const errors = {};

  if (data.name !== undefined) {
    const name = String(data.name || "").trim();

    if (name.length < 2) {
      errors.name = "Name must be at least 2 characters.";
    }
  }

  if (data.phone !== undefined && data.phone !== null) {
    const phone = String(data.phone || "").trim();

    if (phone && phone.length < 6) {
      errors.phone = "Phone number is too short.";
    }
  }

  if (data.address !== undefined && data.address !== null) {
    const address = String(data.address || "").trim();

    if (address && address.length < 3) {
      errors.address = "Address is too short.";
    }
  }

  if (data.avatar !== undefined && data.avatar !== null) {
    const avatar = String(data.avatar || "").trim();

    // Allow empty string because empty string means remove avatar
    if (avatar) {
      try {
        new URL(avatar);
      } catch {
        errors.avatar = "Avatar must be a valid URL.";
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};
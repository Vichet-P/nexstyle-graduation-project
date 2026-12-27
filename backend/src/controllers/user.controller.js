import {
  getAdminCustomersService,
  getProfileService,
  updateCustomerStatusService,
  updateProfileService,
} from "../services/user.service.js";

import { validateProfileInput } from "../utils/user.validation.js";

// ERROR HANDLER
const handleControllerError = (res, error) => {
  console.error("[User Controller Error]:", error);

  if (error.message === "USER_NOT_FOUND") {
    return res.status(404).json({
      success: false,
      message: "User profile not found.",
    });
  }

  if (error.message === "CUSTOMER_NOT_FOUND") {
    return res.status(404).json({
      success: false,
      message: "Customer not found.",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
};

export const getAdminCustomers = async (req, res) => {
  try {
    const customers = await getAdminCustomersService();

    return res.status(200).json({
      success: true,
      customers,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

export const updateCustomerStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (Number.isNaN(Number(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID.",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be a boolean value.",
      });
    }

    const customer = await updateCustomerStatusService(id, isActive);

    return res.status(200).json({
      success: true,
      customer,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// GET PROFILE
export const getProfile = async (req, res) => {
  try {
    const profile = await getProfileService(req.user.id);

    return res.status(200).json({
      success: true,
      profile,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};


// UPDATE PROFILE
export const updateProfile = async (req, res) => {
  try {
    const { valid, errors } = validateProfileInput(req.body);

    if (!valid) {
      return res.status(422).json({
        success: false,
        errors,
      });
    }

    const profile = await updateProfileService(req.user.id, req.body);

    return res.status(200).json({
      success: true,
      profile,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

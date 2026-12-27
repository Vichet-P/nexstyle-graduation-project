import {
  createPromoService,
  updatePromoService,
  deletePromoService,
  applyPromoService,
  getAllPromosService,
  getPromoDetailService,
  sendPromoToCustomersService,
} from "../services/promo.service.js";

import {
  validatePromoInput,
  validateApplyPromoInput,
} from "../utils/promo.validation.js";

const isValidId = (id) => {
  return !isNaN(Number(id));
};

const ERROR_MESSAGES = {
  PROMO_NOT_FOUND: "Promo code not found.",
  REWARD_VOUCHER_CODE_IMMUTABLE: "An issued reward voucher code cannot be renamed.",
  PROMO_CODE_EXISTS: "Promo code already exists.",
  PROMO_INACTIVE: "Promo code is inactive.",
  PROMO_NOT_STARTED: "Promo code is not active yet.",
  PROMO_EXPIRED: "Promo code has expired.",
  PROMO_USAGE_LIMIT_REACHED: "Promo code usage limit reached.",
  PROMO_MINIMUM_ORDER_NOT_MET: "Order total does not meet the promo minimum.",
  PROMO_NOT_SENDABLE: "Promo code must be active before sending.",
};


const handleError = (res, error) => {
  console.error("[Promo Controller Error]", error);

  // Handle invalid promotion input
  if (error.message === "INVALID_PROMO_INPUT") {
    return res.status(400).json({
      message: "INVALID_PROMO_INPUT",
      errors: error.errors,
    });
  }

  // Handle known promotion errors
  if (ERROR_MESSAGES[error.message]) {
    return res.status(400).json({
      success: false,
      message: ERROR_MESSAGES[error.message],
    });
  }

  // Handle unexpected errors
  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
};


// =================================================
// CREATE PROMO
// =================================================

export const createPromo = async (req, res) => {
  try {
    const { valid, errors } = validatePromoInput(req.body);

    if (!valid) {
      return res.status(422).json({
        success: false,
        errors,
      });
    }

    const promo = await createPromoService(req.body);

    return res.status(201).json({
      success: true,
      promo,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// =================================================
// SEND PROMO TO CUSTOMERS
// =================================================

export const sendPromoToCustomers = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Promo ID.",
      });
    }

    const result = await sendPromoToCustomersService(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Promo sent to customers successfully.",
      ...result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// =================================================
// UPDATE PROMO
// =================================================

export const updatePromo = async (req, res) => {
  try {
    // FIX: Added the isValidId check to prevent database crash
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Promo ID.",
      });
    }

    const promo = await updatePromoService(req.params.id, req.body);

    return res.status(200).json({
      success: true,
      promo,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// =================================================
// DELETE PROMO
// =================================================

export const deletePromo = async (req, res) => {
  try {
    // FIX: Added the isValidId check to prevent database crash
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Promo ID.",
      });
    }

    await deletePromoService(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Promo code deleted successfully.",
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// =================================================
// APPLY PROMO
// =================================================

export const applyPromo = async (req, res) => {
  try {
    const { code, cartTotal } = req.body;

    const { valid, errors } = validateApplyPromoInput(code, cartTotal);

    if (!valid) {
      return res.status(422).json({
        success: false,
        errors,
      });
    }

    const data = await applyPromoService(code, cartTotal, req.user.id);

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// =================================================
// GET ALL PROMOS
// =================================================
export const getAllPromos = async (req, res) => {
  try {
    const promos = await getAllPromosService({ publicOnly: req.user?.role === "STAFF" });

    return res.status(200).json({
      success: true,
      promos,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// =================================================
// GET PROMO DETAIL
// =================================================
export const getPromoDetail = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Promo ID.",
      });
    }

    const promo = await getPromoDetailService(req.params.id);

    return res.status(200).json({
      success: true,
      promo,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

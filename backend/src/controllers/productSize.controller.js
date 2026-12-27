import {
  addProductSizeService,
  updateProductSizeService,
  transferVariantStock,
  saveInventoryMatrix,
  removeInventoryColor,
  deleteProductSizeService,
  getProductSizesService,
  getInventoryService,
} from "../services/productSize.service.js";

// =================================================
// ERROR HANDLER
// =================================================
const handleProductSizeError = (res, error) => {
  console.error("[Product Size Controller Error]:", error);

  // FIX: Handle dynamic errors specifically
  if (error.message === "SIZE_STOCK_EXCEEDS_PRODUCT_STOCK") {
    return res.status(400).json({
      success: false,
      message: `Product size stock cannot be greater than product stock. Product stock: ${error.maxStock}`,
    });
  }

  if (error.message === "ALL_SIZES_EXIST") {
    return res.status(400).json({
      success: false,
      message: `All specified sizes already exist. Conflicting sizes: ${error.conflicting.join(", ")}`,
    });
  }

  if (error.code === "P2002") return res.status(409).json({ success: false, message: "This color and size already exist." });
  if (error.code === "P2003") return res.status(409).json({ success: false, message: "The variant is in use." });

  // Handle standard static errors
  const errorMap = {
    PRODUCT_NOT_FOUND: {
      status: 404,
      message: "The parent product was not found.",
    },
    SIZE_NOT_FOUND: {
      status: 404,
      message: "The requested product size was not found.",
    },
    COLOR_NOT_FOUND: { status: 404, message: "The color was not found for this product." },
    DUPLICATE_VARIANT: { status: 409, message: "This color and size already exist." },
    NEW_VARIANT_REQUIRES_ZERO_STOCK: { status: 400, message: "Create the variant at zero stock, then use an inventory operation." },
    VARIANT_IN_USE: { status: 409, message: "This variant is referenced by a cart or order." },
    VARIANT_HAS_STOCK: { status: 409, message: "Transfer or adjust this variant's stock before removing it." },
    INSUFFICIENT_STOCK: { status: 409, message: "The source variant does not have enough stock." },
    INVALID_STOCK: {
      status: 400,
      message: "Stock must be a whole number between 0 and 2147483647.",
    },
    SIZE_HAS_OUTSTANDING_ALLOCATION: {
      status: 409,
      message: "This size is linked to an order whose stock may still need to be restored.",
    },
    INVALID_INVENTORY_MATRIX: { status: 400, message: "Check the selected colors, sizes and stock quantities." },
    STALE_INVENTORY: { status: 409, code: "STALE_INVENTORY", message: "Stock changed since you opened this draft. Reload saved inventory and review your quantities before saving." },
    INSUFFICIENT_SIZE_ALLOCATION: { status: 409, message: "The allocation exceeds the unassigned stock for a size." },
    ALLOCATION_STOCK_MISMATCH: { status: 409, message: "Review the saved product and size totals before allocating stock." },
    COLOR_HAS_PHOTOGRAPHS: { status: 409, message: "Reassign this color’s photographs in Product media before removing it." },
    INVALID_SIZE_DATA: {
      status: 400,
      message: "Please provide a valid 'sizes' array in the request payload.",
    },
  };

  const mappedError = errorMap[error.message];

  if (mappedError) {
    return res.status(mappedError.status).json({
      success: false,
      message: mappedError.message,
      ...(mappedError.code && { code: mappedError.code }),
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

// =================================================
// ADD PRODUCT SIZE
// =================================================
export const addProductSize = async (req, res) => {
  try {
    const { productId } = req.params;
    const { sizes } = req.body;

    const result = await addProductSizeService(productId, sizes);

    return res.status(201).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleProductSizeError(res, error);
  }
};

// =================================================
// UPDATE PRODUCT SIZE
// =================================================
export const updateProductSize = async (req, res) => {
  try {
    const { id } = req.params;
    const { stock } = req.body;

    const updatedSize = await updateProductSizeService(id, stock);

    return res.status(200).json({
      success: true,
      size: updatedSize,
    });
  } catch (error) {
    return handleProductSizeError(res, error);
  }
};

// =================================================
// DELETE PRODUCT SIZE
// =================================================
export async function transferStock(req, res) {
  try {
    const variants = await transferVariantStock(Number(req.params.productId), req.body);
    return res.json({ success: true, variants });
  } catch (error) {
    return handleProductSizeError(res, error);
  }
}

export async function saveMatrix(req, res) {
  try {
    await saveInventoryMatrix(Number(req.params.productId), req.body ?? {});
    return res.json({ success: true });
  } catch (error) {
    return handleProductSizeError(res, error);
  }
}

export async function removeColor(req, res) {
  try {
    await removeInventoryColor(Number(req.params.productId), Number(req.params.colorId));
    return res.json({ success: true });
  } catch (error) {
    return handleProductSizeError(res, error);
  }
}

export const deleteProductSize = async (req, res) => {
  try {
    const { id } = req.params;

    const deletedSize = await deleteProductSizeService(id);

    return res.status(200).json({
      success: true,
      message: "Product size deleted successfully.",
      size: deletedSize,
    });
  } catch (error) {
    return handleProductSizeError(res, error);
  }
};

// =================================================
// GET PRODUCT SIZES
// =================================================
export const getProductSizes = async (req, res) => {
  try {
    const { productId } = req.params;

    const sizes = await getProductSizesService(productId);

    return res.status(200).json({
      success: true,
      sizes,
    });
  } catch (error) {
    return handleProductSizeError(res, error);
  }
};

// =================================================
// GET INVENTORY
// =================================================
export const getInventory = async (req, res) => {
  try {
    const inventory = await getInventoryService();

    return res.set("Cache-Control", "private, no-store").status(200).json({
      success: true,
      inventory,
      canManageInventory: res.locals.permissionCapabilities?.canManageInventory === true,
    });
  } catch (error) {
    return handleProductSizeError(res, error);
  }
};

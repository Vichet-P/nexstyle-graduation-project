import { validateProductInput } from "../utils/product.validation.js";
import { saveProductSizeGuide } from "../services/product-size-guide.service.js";
import { createProductColor, updateProductColor, setProductImageColor } from "../services/productColor.service.js";
import {
  createProductService,
  getProductsService,
  getProductByIdService,
  updateProductService,
  deleteProductService,
} from "../services/product.service.js";

// =================================================
// ERROR HANDLER
// =================================================
const handleControllerError = (res, error) => {
  console.error("[Product Controller Error]:", error);

  // 1. Catch Prisma Type/Validation Errors (e.g., sending text 'adf' instead of a number)
  if (error.name === "PrismaClientValidationError") {
    return res.status(400).json({
      success: false,
      message:
        "Invalid data format provided. Please ensure numeric fields (like price, stock, categoryId) contain valid numbers.",
    });
  }

  if (error.code === "P2000") {
    return res.status(400).json({
      success: false,
      message: `The value for ${error.meta?.column_name || "one of the fields"} is too long.`,
    });
  }

  // 2. Catch Prisma Unique Constraint Errors
  if (error.code === "P2002") {
    return res.status(409).json({
      success: false,
      message: "A record with this unique data already exists.",
    });
  }
  if (error.code === "P2003") {
    return res.status(409).json({
      success: false,
      message: "Cannot delete this product. It is currently linked to existing sizes, images, carts, or order history.",
    });
  }
  if (error.code === "P2025") {
    return res.status(404).json({
      success: false,
      message: "The requested record was not found in the database. It may have already been removed.",
    });
  }

  // 3. Clean object-mapping pattern for our custom business logic errors
  const errorMap = {
    INVALID_COLOR: { status: 400, message: "Provide a named color, a stable key on creation, and an optional #RRGGBB value." },
    COLOR_NOT_FOUND: { status: 404, message: "The named color was not found for this product." },
    PRODUCT_IMAGE_NOT_FOUND: { status: 404, message: "The image was not found for this product." },
    PRODUCT_NOT_FOUND: {
      status: 404,
      message: "The requested product does not exist.",
    },
    CATEGORY_NOT_FOUND: {
      status: 404,
      message: "The specified system category was not found.",
    },
    SIZE_STOCK_EXCEEDS_PRODUCT_STOCK: {
      status: 400,
      message: "Product size cannot be greater than product stock.",
    },
    SIZE_NOT_FOUND: {
      status: 404,
      message: "The requested product size was not found.",
    },
    ALL_SIZES_EXIST: {
      status: 400,
      message: "All specified sizes already exist for this product.",
    },
    INVALID_PRODUCT_PRICE: {
      status: 422,
      message: "Price must be a positive whole-VND amount.",
    },
    INVALID_DISCOUNT_PERCENT: {
      status: 422,
      message: "Discount percent must produce a positive whole-VND sale price.",
    },
    INVALID_DISCOUNT_PRICE: {
      status: 422,
      message: "Discount price must be positive, whole VND, and below the product price.",
    },
  };

  const mappedError = errorMap[error.message];

  if (mappedError) {
    return res.status(mappedError.status).json({
      success: false,
      message: mappedError.message,
    });
  }

  // 4. Fallback for unexpected crashes
  return res.status(500).json({
    success: false,
    message:
      "An internal server error occurred. Please check your request payload.",
  });
};

// =================================================
// CREATE PRODUCT
// =================================================
export async function updateSizeGuide(req, res) {
  try {
    const { sizeGuide } = await saveProductSizeGuide(Number(req.params.productId), req.body?.sizeGuide);
    return res.json({ success: true, sizeGuide });
  } catch (error) {
    if (error.code === "INVALID_SIZE_GUIDE") {
      return res.status(400).json({ success: false, message: error.message });
    }
    return handleControllerError(res, error);
  }
}

export async function addColor(req, res) {
  try {
    const color = await createProductColor(Number(req.params.productId), req.body);
    return res.status(201).json({ success: true, color });
  } catch (error) {
    return handleControllerError(res, error);
  }
}

export async function editColor(req, res) {
  try {
    const color = await updateProductColor(Number(req.params.productId), Number(req.params.colorId), req.body);
    return res.json({ success: true, color });
  } catch (error) {
    return handleControllerError(res, error);
  }
}

export async function assignImageColor(req, res) {
  try {
    const image = await setProductImageColor(Number(req.params.productId), Number(req.params.imageId), req.body?.colorId);
    return res.json({ success: true, image });
  } catch (error) {
    return handleControllerError(res, error);
  }
}

export const createProduct = async (req, res) => {
  try {
    // FIX: Default to an empty object so destructuring never crashes the app
    const body = req.body || {};

    const {
      name,
      description,
      price,
      discountPrice,
      discountPercent,
      stock = 0,
      image,
      images,
      categoryId,
      brand,
      gender,
      isFeatured,
    } = body;

    const normalizedImages = Array.isArray(images)
      ? images
      : image
        ? [image]
        : [];

    const { valid, errors } = validateProductInput({
      name,
      description,
      price,
      discountPrice,
      discountPercent,
      stock,
      categoryId,
    });

    if (!valid) return res.status(422).json({ success: false, errors });

    const product = await createProductService({
      name,
      description,
      price,
      discountPrice,
      discountPercent,
      stock,
      categoryId,
      brand,
      gender,
      isFeatured,
      images: normalizedImages,
    });

    return res.status(201).json({ success: true, product });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// =================================================
// GET ALL PRODUCTS
// =================================================
const sendProducts = async (req, res, includeInactive) => {
  try {
    const result = await getProductsService({ ...req.query, includeInactive });
    return res.status(200).json({
      success: true,
      products: result.products,
      pagination: result.pagination,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// =================================================
// GET PRODUCT BY ID
// =================================================
export const getProducts = (req, res) => sendProducts(req, res, undefined);
export const getManagedProducts = (req, res) => sendProducts(req, res, req.query.includeInactive);

export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    if (isNaN(Number(id)))
      return res.status(400).json({
        success: false,
        message: "Invalid Product ID size structure.",
      });

    const product = await getProductByIdService(id);
    return res.status(200).json({ success: true, product });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// =================================================
// UPDATE PRODUCT
// =================================================
export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    if (isNaN(Number(id)))
      return res.status(400).json({
        success: false,
        message: "Invalid Product ID size structure.",
      });

    // FIX: Also safeguard update payload
    const body = req.body || {};
    const product = await updateProductService(id, body);

    return res.status(200).json({ success: true, product });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// =================================================
// DELETE PRODUCT
// =================================================
export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    if (isNaN(Number(id)))
      return res.status(400).json({
        success: false,
        message: "Invalid Product ID size structure.",
      });

    await deleteProductService(id);
    
    return res.status(200).json({
      success: true,
      // FIX: Updated message to reflect the soft delete logic
      message: "Product successfully archived and removed from the storefront.",
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

import { validateCategoryInput } from "../utils/category.validation.js";
import {
  createCategoryService,
  getCategoriesService,
  updateCategoryService,
  deleteCategoryService,
} from "../services/category.service.js";

// =================================================
// ERROR HANDLER
// =================================================
const handleCategoryError = (res, error) => {
  console.error("[Category Controller Error]:", error);

  if (error.message === "CATEGORY_EXISTS") {
    return res.status(409).json({
      success: false,
      message: "A category with this name already exists.",
    });
  }

  if (error.message === "CATEGORY_NOT_FOUND") {
    return res.status(404).json({
      success: false,
      message: "The requested category does not exist.",
    });
  }

  // Handle foreign key block (e.g., trying to delete a category that has products)
  if (error.code === "P2003") {
    return res.status(409).json({
      success: false,
      message:
        "Cannot delete this category because it currently contains products.",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

// =================================================
// CREATE CATEGORY
// =================================================
export const createCategory = async (req, res) => {
  try {
    const { name, description } = req.body || {};

    const { valid, errors } = validateCategoryInput({ name });

    if (!valid) {
      return res.status(422).json({
        success: false,
        errors,
      });
    }

    const category = await createCategoryService({ name, description });

    return res.status(201).json({
      success: true,
      category,
    });
  } catch (error) {
    return handleCategoryError(res, error);
  }
};

// =================================================
// GET CATEGORIES
// =================================================
export const getCategories = async (req, res) => {
  try {
    const categories = await getCategoriesService();

    return res.status(200).json({
      success: true,
      categories,
    });
  } catch (error) {
    return handleCategoryError(res, error);
  }
};

// =================================================
// UPDATE CATEGORY
// =================================================
export const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body || {};

    if (isNaN(Number(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Category ID.",
      });
    }

    const category = await updateCategoryService({ id, name, description });

    return res.status(200).json({
      success: true,
      category,
    });
  } catch (error) {
    return handleCategoryError(res, error);
  }
};

// =================================================
// DELETE CATEGORY
// =================================================
export const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;

    if (isNaN(Number(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Category ID.",
      });
    }

    await deleteCategoryService({ id });

    return res.status(200).json({
      success: true,
      message: "Category deleted successfully",
    });
  } catch (error) {
    return handleCategoryError(res, error);
  }
};

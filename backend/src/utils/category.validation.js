export const validateCategoryInput = ({ name }) => {
  const errors = {};

  if (!name || name.trim().length < 2) {
    errors.name = "Category name must be at least 2 characters";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

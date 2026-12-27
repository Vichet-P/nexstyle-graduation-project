import { isUnspecifiedVariant } from "../../../utils/productVariants";

export const PRODUCT_FORM_SIZES = ["S", "M", "L", "XL"];

export const getTotalStock = (sizeStocks) =>
  Object.values(sizeStocks).reduce((sum, value) => sum + Number(value || 0), 0);

const getInitialSizeStocks = (product) => {
  const stocks = Object.fromEntries(PRODUCT_FORM_SIZES.map((size) => [size, "0"]));

  (product?.sizes || []).forEach((item) => {
    if (isUnspecifiedVariant(item) && PRODUCT_FORM_SIZES.includes(item.size)) {
      stocks[item.size] = String(item.stock || 0);
    }
  });

  return stocks;
};

const getDiscountPercent = (product) => {
  if (product?.discountPercent !== undefined && product?.discountPercent !== null) {
    return product.discountPercent;
  }

  const price = Number(product?.price || 0);
  const discountPrice = Number(product?.discountPrice || 0);

  if (!price || !discountPrice || discountPrice >= price) {
    return "";
  }

  return Number((((price - discountPrice) / price) * 100).toFixed(2));
};

export const getProductFormInitialValues = (product) => {
  if (!product) {
    return {
      values: {
        name: "",
        description: "",
        price: "",
        discountPercent: "",
        categoryId: "",
        brand: "",
        gender: "UNISEX",
        isFeatured: false,
        imageUrls: [],
      },
      sizeStocks: getInitialSizeStocks(),
    };
  }

  return {
    values: {
      name: product.name || "",
      description: product.description || "",
      price: product.price ?? "",
      discountPercent: getDiscountPercent(product),
      categoryId: product.categoryId || "",
      brand: product.brand || "",
      gender: product.gender || "UNISEX",
      isFeatured: Boolean(product.isFeatured),
      imageUrls: (product.images || []).map((item) => item.imageUrl),
    },
    sizeStocks: getInitialSizeStocks(product),
  };
};

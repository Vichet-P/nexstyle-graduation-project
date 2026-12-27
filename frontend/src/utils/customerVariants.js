import { UNSPECIFIED_COLOR } from "./productVariants";

const namedColors = product => (product.colors || []).filter(color =>
  color.id != null && color.key !== UNSPECIFIED_COLOR && color.name?.trim(),
);

export const hasNamedColors = product => namedColors(product).length > 0 ||
  (product.sizes || []).some(variant => variant.color?.key && variant.color.key !== UNSPECIFIED_COLOR);

export const hasVariantContract = product => Array.isArray(product.colors) ||
  (product.sizes || []).some(variant => Object.hasOwn(variant, "colorId"));

export const sameVariantId = (first, second) => first != null && second != null && String(first) === String(second);
export const variantStock = value => Number.isInteger(value) && value >= 0 ? value : null;

export const isSizeOnlyVariant = (product, variant) => variant.color?.key === UNSPECIFIED_COLOR ||
  (variant.colorId == null && !variant.color) ||
  (product.colors || []).some(color => color.key === UNSPECIFIED_COLOR && sameVariantId(color.id, variant.colorId));

export function shoppingVariants(product) {
  const variants = (product.sizes || []).filter(variant => !hasVariantContract(product) || variant.id != null);
  const colors = namedColors(product).flatMap(color => {
    const sizes = variants.filter(variant => sameVariantId(variant.colorId ?? variant.color?.id, color.id));
    return sizes.length ? [{ ...color, sizes, inStock: sizes.some(variant => variantStock(variant.stock) > 0) }] : [];
  });
  const sizeOnly = variants.filter(variant => isSizeOnlyVariant(product, variant));
  const sizeOnlyInStock = sizeOnly.some(variant => variantStock(variant.stock) > 0);
  return {
    colors, sizeOnly, sizeOnlyInStock,
    inStock: sizeOnlyInStock || colors.some(color => color.inStock),
  };
}

export function variantForCartItem(item, product) {
  if (!Array.isArray(product?.sizes) || item.requiresVariantReselection) return undefined;
  if (Object.hasOwn(item, "productSizeId")) {
    return product.sizes.find(variant => sameVariantId(variant.id, item.productSizeId));
  }
  // Older responses can only identify legacy items by size.
  if (hasNamedColors(product)) return undefined;
  const matches = product.sizes.filter(variant => variant.size === item.size && isSizeOnlyVariant(product, variant));
  return matches.length === 1 ? matches[0] : undefined;
}

export function cartVariantSelection(product, variant) {
  if (!variant) return null;
  if (hasVariantContract(product)) return variant.id == null ? null : { productSizeId: variant.id };
  return variantForCartItem({ size: variant.size }, product) ? { size: variant.size } : null;
}

export const requiresVariantReselection = item => item.requiresVariantReselection === true ||
  (Object.hasOwn(item, "productSizeId") && item.productSizeId == null);

export const cartColorName = item => item.color?.key === UNSPECIFIED_COLOR ? null : item.color?.name;

export function productPhotos(product, colorId) {
  const photos = (product?.images || []).filter(photo => photo?.imageUrl || photo?.url);
  const selected = colorId === undefined ? photos : [
    ...photos.filter(photo => sameVariantId(photo.colorId, colorId)),
    ...photos.filter(photo => photo.colorId == null),
  ];
  return selected.map(photo => photo.imageUrl || photo.url);
}

export function cartItemPhoto(item, product, variant) {
  if (!product) return Object.hasOwn(item, "productSizeId") ? null : item.image;
  const colorId = variant?.colorId ?? item.color?.id ?? null;
  return productPhotos(product, colorId)[0] || (!hasVariantContract(product) && item.image) || null;
}

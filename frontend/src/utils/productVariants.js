export const UNSPECIFIED_COLOR = "unspecified";
export const MAX_VARIANT_STOCK = 2147483647;
export const COLOR_HEX = /^#[0-9a-f]{6}$/i;

export const isUnspecifiedVariant = variant => !variant.color || variant.color.key === UNSPECIFIED_COLOR;
export const variantColor = variant => isUnspecifiedVariant(variant) ? "Unspecified" : variant.color.name;
export const variantLabel = variant => `${variantColor(variant)} · ${variant.size}`;
export const isVariantQuantity = value => /^\d+$/.test(String(value)) && Number(value) <= MAX_VARIANT_STOCK;

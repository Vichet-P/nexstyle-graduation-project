import prisma from "../config/prisma.js";
import { lockInventoryProduct } from "../utils/inventory-lock.js";
import { retryTransaction } from "../utils/transaction-retry.js";

export const UNSPECIFIED_COLOR = "unspecified";
export const isVariantId = id => Number.isInteger(id) && id > 0 && id <= 2147483647;

export function withProductLock(productId, work, missing = "PRODUCT_NOT_FOUND") {
  if (!isVariantId(productId)) throw new Error(missing);
  return retryTransaction(() => prisma.$transaction(async tx => {
    if (!await lockInventoryProduct(tx, productId)) throw new Error(missing);
    return work(tx);
  }, { isolationLevel: "ReadCommitted" }));
}

function metadata(input) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const hex = input.hex ?? null;
  if (!name || name.length > 191 || (hex !== null && (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)))) {
    throw new Error("INVALID_COLOR");
  }
  return { name, hex: hex?.toUpperCase() ?? null };
}

export function createProductColor(productId, input = {}) {
  const key = typeof input?.key === "string" ? input.key.trim().toLowerCase() : "";
  if (key === UNSPECIFIED_COLOR || key.length > 191 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) {
    throw new Error("INVALID_COLOR");
  }
  const details = metadata(input);
  return withProductLock(productId, tx => tx.productColor.create({ data: { productId, key, ...details } }));
}

async function findNamedColor(tx, productId, id) {
  if (!isVariantId(id)) throw new Error("INVALID_COLOR");
  const color = await tx.productColor.findFirst({ where: { id, productId, key: { not: UNSPECIFIED_COLOR } } });
  if (!color) throw new Error("COLOR_NOT_FOUND");
  return color;
}

export function updateProductColor(productId, colorId, input) {
  if (!input || input.key !== undefined) throw new Error("INVALID_COLOR");
  return withProductLock(productId, async tx => {
    const color = await findNamedColor(tx, productId, colorId);
    const details = metadata({
      name: input.name === undefined ? color.name : input.name,
      hex: input.hex === undefined ? color.hex : input.hex,
    });
    return tx.productColor.update({ where: { id: color.id }, data: details });
  });
}

export function setProductImageColor(productId, imageId, colorId) {
  if (!isVariantId(imageId)) throw new Error("PRODUCT_IMAGE_NOT_FOUND");
  return withProductLock(productId, async tx => {
    if (colorId !== null) await findNamedColor(tx, productId, colorId);
    const image = await tx.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) throw new Error("PRODUCT_IMAGE_NOT_FOUND");
    return tx.productImage.update({ where: { id: image.id }, data: { colorId } });
  });
}

import prisma from "../config/prisma.js";
import { classifyStock } from "../utils/stock-status.js";
import { isVariantId, UNSPECIFIED_COLOR, withProductLock } from "./productColor.service.js";

const maxStock = 2147483647;

function stockQuantity(value) {
  const stock = typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
  if (!Number.isInteger(stock) || stock < 0 || stock > maxStock) throw new Error("INVALID_STOCK");
  return stock;
}

async function mutateProductStock(productId, mutate, missing = "PRODUCT_NOT_FOUND") {
  return withProductLock(productId, async tx => {
    const result = await mutate(tx);

    const { _sum } = await tx.productSize.aggregate({ where: { productId }, _sum: { stock: true } });
    await tx.product.update({ where: { id: productId }, data: { stock: stockQuantity(_sum.stock ?? 0) } });
    return result;
  }, missing);
}

async function mutateExistingSize(sizeId, mutate) {
  const id = Number(sizeId);
  if (!isVariantId(id)) throw new Error("SIZE_NOT_FOUND");
  const current = await prisma.productSize.findUnique({ where: { id }, select: { productId: true } });
  if (!current) throw new Error("SIZE_NOT_FOUND");

  return mutateProductStock(current.productId, async tx => {
    // The first lookup only identifies the lock target. The size could have
    // been removed while this request waited for the product lock.
    const size = await tx.productSize.findUnique({ where: { id }, include: { color: true } });
    if (!size || size.productId !== current.productId) throw new Error("SIZE_NOT_FOUND");
    return mutate(tx, size);
  }, "SIZE_NOT_FOUND");
}

export async function addProductSizeService(productId, sizes) {
  if (!Array.isArray(sizes) || sizes.length === 0 || sizes.some(entry => typeof entry?.size !== "string" || !entry.size.trim())) {
    throw new Error("INVALID_SIZE_DATA");
  }

  const id = Number(productId);
  if (sizes.some(entry => entry.size.trim().length > 191 ||
      (entry.colorId !== undefined && !isVariantId(entry.colorId)))) throw new Error("INVALID_SIZE_DATA");

  return mutateProductStock(id, async tx => {
    const colors = await tx.productColor.findMany({ where: { productId: id } });
    const unspecified = colors.find(color => color.key === UNSPECIFIED_COLOR);
    const ownedColors = new Map(colors.map(color => [color.id, color]));
    const existing = await tx.productSize.findMany({ where: { productId: id } });
    const skipped = [];
    const newSizes = [];
    for (const entry of sizes) {
      const color = entry.colorId === undefined ? unspecified : ownedColors.get(entry.colorId);
      if (!color) throw new Error("COLOR_NOT_FOUND");
      const size = entry.size.trim();
      const stock = stockQuantity(entry.stock === undefined && color.key !== UNSPECIFIED_COLOR ? 0 : entry.stock);
      if (color.key !== UNSPECIFIED_COLOR && stock !== 0) throw new Error("NEW_VARIANT_REQUIRES_ZERO_STOCK");
      if (existing.some(row => row.colorId === color.id && row.size === size)) {
        if (entry.colorId !== undefined) throw new Error("DUPLICATE_VARIANT");
        skipped.push(size);
        continue;
      }
      newSizes.push({ productId: id, colorId: color.id, size, stock });
    }
    // The MySQL unique index also rejects duplicates with equivalent collation.
    if (!newSizes.length) {
      const error = new Error("ALL_SIZES_EXIST");
      error.conflicting = skipped;
      throw error;
    }
    await tx.productSize.createMany({ data: newSizes });
    const finalSizes = await tx.productSize.findMany({ where: { productId: id }, include: { color: true } });
    return { inserted: newSizes.map(entry => entry.size), skipped, sizes: finalSizes };
  });
}

export async function updateProductSizeService(sizeId, stock) {
  const quantity = stockQuantity(stock);
  return mutateExistingSize(sizeId, (tx, size) =>
    tx.productSize.update({ where: { id: size.id }, data: { stock: quantity } }));
}

export function transferVariantStock(productId, { fromVariantId, toVariantId, quantity } = {}) {
  if (!isVariantId(fromVariantId) || !isVariantId(toVariantId) || fromVariantId === toVariantId) {
    throw new Error("INVALID_SIZE_DATA");
  }
  const units = stockQuantity(quantity);
  if (units === 0) throw new Error("INVALID_STOCK");
  return mutateProductStock(productId, async tx => {
    const variants = await tx.productSize.findMany({
      where: { productId, id: { in: [fromVariantId, toVariantId] } },
    });
    const source = variants.find(variant => variant.id === fromVariantId);
    const destination = variants.find(variant => variant.id === toVariantId);
    if (!source || !destination) throw new Error("SIZE_NOT_FOUND");
    if (source.stock < units) throw new Error("INSUFFICIENT_STOCK");
    await tx.productSize.update({ where: { id: source.id }, data: { stock: { decrement: units } } });
    await tx.productSize.update({ where: { id: destination.id }, data: { stock: stockQuantity(destination.stock + units) } });
    return tx.productSize.findMany({
      where: { productId, id: { in: [fromVariantId, toVariantId] } }, include: { color: true },
    });
  });
}


const matrixSizes = new Set(["S", "M", "L", "XL"]);

function sameInventory(baseline, product, sizes) {
  const stockById = new Map(baseline.variants.map(row => [row.id, row.stock]));
  return product.stock === baseline.productStock && stockById.size === baseline.variants.length &&
    stockById.size === sizes.length && sizes.every(size => stockById.get(size.id) === size.stock);
}

export async function saveInventoryMatrix(productId, { mode, baseline, changes } = {}) {
  const allocating = mode === "allocate";
  if ((!allocating && mode !== "stock") || !baseline || !Array.isArray(baseline.variants) ||
      !Array.isArray(changes) || !changes.length || changes.some(row => !row || !isVariantId(row.colorId) ||
        typeof row.size !== "string" || !row.size.trim() || row.size.length > 191)) {
    throw new Error("INVALID_INVENTORY_MATRIX");
  }
  stockQuantity(baseline.productStock);
  const identities = new Set();
  for (const row of baseline.variants) {
    if (!row || !isVariantId(row.id)) throw new Error("INVALID_INVENTORY_MATRIX");
    stockQuantity(row.stock);
  }
  for (const row of changes) {
    const key = `${row.colorId}:${row.size.trim().toUpperCase()}`;
    if (identities.has(key)) throw new Error("DUPLICATE_VARIANT");
    identities.add(key);
    stockQuantity(row.quantity);
  }

  return mutateProductStock(productId, async tx => {
    const product = await tx.product.findUnique({ where: { id: productId }, select: { stock: true } });
    const sizes = await tx.productSize.findMany({ where: { productId } });
    if (!sameInventory(baseline, product, sizes)) throw new Error("STALE_INVENTORY");
    const colors = await tx.productColor.findMany({ where: { productId } });
    const ownedColors = new Map(colors.map(color => [color.id, color]));
    const unassigned = colors.find(color => color.key === UNSPECIFIED_COLOR);
    if (allocating && product.stock !== sizes.reduce((sum, row) => sum + row.stock, 0)) {
      throw new Error("ALLOCATION_STOCK_MISMATCH");
    }

    const byColorAndSize = new Map(sizes.map(row => [`${row.colorId}:${row.size}`, row]));
    const deductions = new Map();
    const updates = [];
    const additions = [];
    for (const row of changes) {
      if (!ownedColors.has(row.colorId)) throw new Error("COLOR_NOT_FOUND");
      const current = byColorAndSize.get(`${row.colorId}:${row.size}`);
      if (!current && !matrixSizes.has(row.size)) throw new Error("INVALID_INVENTORY_MATRIX");
      const quantity = stockQuantity(row.quantity);
      if (allocating) {
        if (!unassigned || row.colorId === unassigned.id) throw new Error("INVALID_INVENTORY_MATRIX");
        deductions.set(row.size, (deductions.get(row.size) ?? 0) + quantity);
      }
      const stock = allocating ? stockQuantity((current?.stock ?? 0) + quantity) : quantity;
      if (!current) additions.push({ productId, colorId: row.colorId, size: row.size, stock });
      else if (stock !== current.stock) updates.push({ id: current.id, stock });
    }
    for (const [size, units] of deductions) {
      if (!units) continue;
      const source = byColorAndSize.get(`${unassigned.id}:${size}`);
      if (!source || units > source.stock) throw new Error("INSUFFICIENT_SIZE_ALLOCATION");
      updates.push({ id: source.id, stock: source.stock - units });
    }
    for (const { id, stock } of updates) await tx.productSize.update({ where: { id }, data: { stock } });
    if (additions.length) await tx.productSize.createMany({ data: additions });
  });
}

export function removeInventoryColor(productId, colorId) {
  return withProductLock(productId, async tx => {
    const color = await tx.productColor.findFirst({ where: { id: colorId, productId, key: { not: UNSPECIFIED_COLOR } } });
    if (!color) throw new Error("COLOR_NOT_FOUND");
    if (await tx.productImage.findFirst({ where: { colorId, productId }, select: { id: true } })) {
      throw new Error("COLOR_HAS_PHOTOGRAPHS");
    }

    const sizes = await tx.productSize.findMany({ where: { colorId, productId } });
    if (sizes.some(size => size.stock !== 0)) throw new Error("VARIANT_HAS_STOCK");
    if (sizes.length) {
      const sizeIds = sizes.map(size => size.id);
      const where = { productId, productSizeId: { in: sizeIds } };
      if (await tx.cartItem.findFirst({ where, select: { id: true } }) ||
          await tx.orderItem.findFirst({ where, select: { id: true } })) {
        throw new Error("VARIANT_IN_USE");
      }
      await tx.productSize.deleteMany({ where: { productId, id: { in: sizeIds } } });
    }
    await tx.productColor.delete({ where: { id: color.id } });
  });
}

export function deleteProductSizeService(sizeId) {
  return mutateExistingSize(sizeId, async (tx, size) => {
    // A deleted size cannot be restored by an existing allocation. Checkout
    // and stock-restoring transactions use the same product lock.
    const outstanding = await tx.orderItem.findFirst({
      where: {
        productId: size.productId,
        OR: [
          { productSizeId: size.id },
          ...(size.color.key === UNSPECIFIED_COLOR ? [{ productSizeId: null, size: size.size }] : []),
        ],
        order: {
          is: {
            OR: [
              { inventoryAllocationState: { in: ["RESERVED", "RETURN_PENDING"] } },
              { inventoryAllocationState: "LEGACY_UNKNOWN", status: { not: "COMPLETED" } },
              { inventoryAllocationState: "COMMITTED", status: { in: ["PENDING", "PREPARING", "SHIPPED"] } },
            ],
          },
        },
      },
      select: { id: true },
    });
    if (outstanding) throw new Error("SIZE_HAS_OUTSTANDING_ALLOCATION");
    if (await tx.orderItem.findFirst({ where: { productSizeId: size.id }, select: { id: true } }) ||
        await tx.cartItem.findFirst({ where: { productSizeId: size.id }, select: { id: true } })) {
      throw new Error("VARIANT_IN_USE");
    }
    if (size.color.key !== UNSPECIFIED_COLOR && size.stock !== 0) throw new Error("VARIANT_HAS_STOCK");
    return tx.productSize.delete({ where: { id: size.id } });
  });
}

// =================================================
// GET PRODUCT SIZES
// =================================================
export const getProductSizesService = async (productId) => {
  return prisma.productSize.findMany({
    where: { productId: Number(productId) },
    orderBy: [{ colorId: "asc" }, { size: "asc" }],
    include: { color: true },
  });
};

// =================================================
// GET INVENTORY
// =================================================
export const getInventoryService = async () => {
  const [sizes, soldGroups] = await Promise.all([
    prisma.productSize.findMany({
      include: {
        color: true,
        product: {
          include: {
            category: true,
            images: {
              take: 1,
            },
          },
        },
      },
      orderBy: [
        {
          product: {
            name: "asc",
          },
        },
        {
          size: "asc",
        },
      ],
    }),
    prisma.orderItem.groupBy({
      by: ["productId", "size", "productSizeId"],
      where: {
        order: {
          is: {
            status: { not: "CANCELLED" },
            OR: [
              {
                paymentStatus: "PAID",
              },
              {
                paymentMethod: "COD",
              },
            ],
          },
        },
      },
      _sum: {
        quantity: true,
      },
    }),
  ]);

  const namedSales = new Map();
  const unspecifiedSales = new Map();
  for (const item of soldGroups) {
    const totals = item.productSizeId == null ? unspecifiedSales : namedSales;
    const key = item.productSizeId ?? `${item.productId}:${item.size}`;
    totals.set(key, (totals.get(key) ?? 0) + (item._sum.quantity ?? 0));
  }

  return sizes.map((item) => ({
    id: item.id,
    productId: item.productId,
    productName: item.product?.name || "Product",
    categoryName: item.product?.category?.name || "Uncategorized",
    image: item.product?.images?.[0]?.imageUrl || null,
    size: item.size,
    stock: item.stock,
    colorId: item.colorId,
    color: item.color,
    soldQuantity: (namedSales.get(item.id) ?? 0) + (item.color.key === UNSPECIFIED_COLOR
      ? unspecifiedSales.get(`${item.productId}:${item.size}`) ?? 0 : 0),
    status: classifyStock(item.stock),
    createdAt: item.createdAt,
  }));
};

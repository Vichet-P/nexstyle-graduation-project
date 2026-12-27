import prisma from "../config/prisma.js";
import { retryTransaction } from "../utils/transaction-retry.js";
import { lockCart } from "./order-lifecycle.service.js";
import { UNSPECIFIED_COLOR, isVariantId } from "./productColor.service.js";
import { addVnd, asVnd, lineTotalVnd, salePriceVnd, vndNumber } from "../utils/vnd-money.js";


const parsePositiveInteger = (value) => {
  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }

  if (
    typeof value === "string" &&
    !/^[1-9]\d*$/.test(value.trim())
  ) {
    return null;
  }

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0
    ? parsed
    : null;
};


// Add Product To Cart
export const addToCartService = async (userId, productId, size, quantity, productSizeId) => {
  const parsedProductId = Number(productId);
  const parsedQuantity = Number(quantity);

  if (!parsePositiveInteger(quantity) || !parsePositiveInteger(productId)) throw new Error("INVALID_QUANTITY");
  if (productSizeId !== undefined ? !isVariantId(parsePositiveInteger(productSizeId)) : typeof size !== "string" || !size.trim()) {
    throw new Error("VARIANT_RESELECTION_REQUIRED");
  }
  return retryTransaction(() => prisma.$transaction(async tx => {
  await lockCart(tx, userId);
  // Ensure cart exists
  const cart = await tx.cart.upsert({
    where: { userId },
    create: { userId },
    update: { userId },
  });

  // Verify product exists
  const product = await tx.product.findUnique({
    where: {
      id: parsedProductId,
    },
  });

  if (!product?.isActive) throw new Error("PRODUCT_NOT_FOUND");

  const productSize = await tx.productSize.findFirst({
    where: {
      productId: parsedProductId,
      ...(productSizeId === undefined
        ? { size, color: { key: UNSPECIFIED_COLOR } }
        : { id: Number(productSizeId) }),
    },
  });

  if (!productSize) throw new Error("VARIANT_RESELECTION_REQUIRED");

  // Check stock
  if (parsedQuantity > productSize.stock) {
    throw new Error("INSUFFICIENT_STOCK");
  }

  // Check existing cart item
  const existingItem = await tx.cartItem.findFirst({
    where: {
      cartId: cart.id,
      productSizeId: productSize.id,
    },
  });

  // Update quantity if exists
  if (existingItem) {
    const newQuantity = existingItem.quantity + parsedQuantity;

    if (newQuantity > productSize.stock) {
      throw new Error("INSUFFICIENT_STOCK");
    }

    return tx.cartItem.update({
      where: {
        id: existingItem.id,
      },
      data: {
        quantity: newQuantity,
      },
      include: {
        product: {
          include: {
            images: true,
          },
        },
      },
    });
  }

  // Create new cart item
  return tx.cartItem.create({
    data: {
      cartId: cart.id,
      productId: parsedProductId,
      productSizeId: productSize.id,
      size: productSize.size,
      quantity: parsedQuantity,
    },
    include: {
      product: {
        include: {
          images: true,
        },
      },
    },
  });
  }));
};

// Get Current User Cart
export const getCartService = async (userId, db = prisma) => {
  const cart = await db.cart.findUnique({
    where: {
      userId,
    },
    include: {
      cartItems: {
        include: {
          variant: { include: { color: true } },
          product: {
            include: {
              images: true,
            },
          },
        },
      },
    },
  });

  if (!cart) {
    return {
      items: [],
      subtotal: 0,
      totalItems: 0,
    };
  }

  let subtotal = asVnd(0);
  let totalItems = 0;

  const items = cart.cartItems.map((item) => {
    const salePrice = salePriceVnd(item.product);
    const lineTotal = lineTotalVnd(salePrice, item.quantity);

    subtotal = addVnd(subtotal, lineTotal);
    totalItems += item.quantity;
    const price = vndNumber(salePrice);

    return {
      id: item.id,
      productId: item.productId,
      name: item.product.name,
      image:
        item.product.images?.[0]?.imageUrl || null,
      price,
      regularPrice: vndNumber(item.product.price),
      discountPrice: item.product.discountPrice == null
        ? null
        : vndNumber(item.product.discountPrice),
      size: item.size,
      productSizeId: item.productSizeId,
      color: item.variant?.color ?? null,
      variantStock: item.variant?.stock ?? null,
      requiresVariantReselection: item.productSizeId == null,
      quantity: item.quantity,
      stock: item.product.stock,
      lineTotal: vndNumber(lineTotal),
    };
  });

  return {
    items,
    subtotal: vndNumber(subtotal),
    totalItems,
  };
};

// Update Quantity


export const updateCartItemService = async (
  itemId,
  quantity,
  userId,
  db = prisma
) => {
  const parsedItemId = parsePositiveInteger(itemId);
  const parsedQuantity = parsePositiveInteger(quantity);
  const parsedUserId = parsePositiveInteger(userId);

  if (parsedQuantity === null) {
    throw new Error("INVALID_QUANTITY");
  }

  if (parsedItemId === null || parsedUserId === null) {
    throw new Error("ITEM_NOT_FOUND");
  }

  return retryTransaction(() => db.$transaction(async db => {
  await lockCart(db, parsedUserId);
  // Find the authenticated user's cart
  const cart = await db.cart.findUnique({
    where: { userId: parsedUserId },
  });

  if (!cart) {
    throw new Error("ITEM_NOT_FOUND");
  }

  // Only find items belonging to this cart
  const item = await db.cartItem.findFirst({
    where: {
      id: parsedItemId,
      cartId: cart.id,
    },
  });

  if (!item) {
    throw new Error("ITEM_NOT_FOUND");
  }

  if (item.productSizeId == null) throw new Error("VARIANT_RESELECTION_REQUIRED");
  const productSize = await db.productSize.findFirst({
    where: {
      id: item.productSizeId,
      productId: item.productId,
      product: { isActive: true },
    },
  });

  if (!productSize) throw new Error("VARIANT_RESELECTION_REQUIRED");

  if (parsedQuantity > productSize.stock) {
    throw new Error("INSUFFICIENT_STOCK");
  }

  return db.cartItem.update({
    where: {
      id: item.id,
    },
    data: {
      quantity: parsedQuantity,
    },
    include: {
      product: {
        include: {
          images: true,
        },
      },
    },
  });
  }));
};



export const removeCartItemService = async (
  itemId,
  userId,
  db = prisma
) => {
  const parsedItemId = parsePositiveInteger(itemId);
  const parsedUserId = parsePositiveInteger(userId);

  if (parsedItemId === null || parsedUserId === null) {
    throw new Error("ITEM_NOT_FOUND");
  }

  return retryTransaction(() => db.$transaction(async db => {
  await lockCart(db, parsedUserId);
  const cart = await db.cart.findUnique({
    where: {
      userId: parsedUserId,
    },
  });

  if (!cart) {
    throw new Error("ITEM_NOT_FOUND");
  }

  const item = await db.cartItem.findFirst({
    where: {
      id: parsedItemId,
      cartId: cart.id,
    },
  });

  if (!item) {
    throw new Error("ITEM_NOT_FOUND");
  }

  await db.cartItem.delete({
    where: {
      id: item.id,
    },
  });
  }));
};



// Clear Cart
export const clearCartService = async (userId) => {
  return retryTransaction(() => prisma.$transaction(async tx => {
  await lockCart(tx, userId);
  const cart = await tx.cart.findUnique({
    where: {
      userId,
    },
  });

  if (!cart) {
    return;
  }

  await tx.cartItem.deleteMany({
    where: {
      cartId: cart.id,
    },
  });
  }));
};

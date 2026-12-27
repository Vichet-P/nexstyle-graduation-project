import prisma from "../config/prisma.js";

const PRODUCT_INCLUDE = {
  product: {
    include: {
      category: true,
      images: true,
      sizes: true,
    },
  },
};

const findWishlistItem = (userId, productId) =>
  prisma.wishlist.findUnique({
    where: { userId_productId: { userId, productId } },
  });

export const addToWishlistService = async (userId, productId) => {
  const [product, existing] = await Promise.all([
    prisma.product.findUnique({ where: { id: productId } }),
    findWishlistItem(userId, productId),
  ]);

  if (!product) throw new Error("PRODUCT_NOT_FOUND");
  if (existing) throw new Error("ALREADY_IN_WISHLIST");

  return prisma.wishlist.create({
    data: { userId, productId },
    include: { product: { include: { images: true } } },
  });
};

export const getWishlistService = async (userId) =>
  prisma.wishlist.findMany({
    where: { userId },
    include: PRODUCT_INCLUDE,
    orderBy: { createdAt: "desc" },
  });

export const removeFromWishlistService = async (userId, productId) => {
  const item = await findWishlistItem(userId, productId);
  if (!item) throw new Error("NOT_IN_WISHLIST");
  await prisma.wishlist.delete({ where: { id: item.id } });
};

export const checkWishlistService = async (userId, productId) => {
  const item = await findWishlistItem(userId, productId);
  return !!item;
};

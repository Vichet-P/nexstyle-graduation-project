import prisma from "../config/prisma.js";

export const trackBehaviorService = async (userId, productId, actionType) => {
  const product = await prisma.product.findUnique({
    where: {
      id: Number(productId),
    },
    select: {
      id: true,
    },
  });

  if (!product) {
    throw new Error("PRODUCT_NOT_FOUND");
  }

  return prisma.userBehavior.create({
    data: {
      userId: Number(userId),
      productId: Number(productId),
      actionType,
    },
  });
};

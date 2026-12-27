import prisma from "../config/prisma.js";

// =================================================
// CREATE REVIEW
// =================================================
export const createReviewService = async (
  userId,
  productId,
  rating,
  comment,
) => {
  try {
    const review = await prisma.review.create({
      data: {
        userId: Number(userId),
        productId: Number(productId),
        rating: Number(rating),
        comment,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
      },
    });

    return review;
  } catch (error) {
    if (error.code === "P2002") {
      throw new Error("REVIEW_ALREADY_EXISTS");
    }

    if (error.code === "P2003") {
      throw new Error("PRODUCT_NOT_FOUND");
    }

    throw error;
  }
};

// =================================================
// GET PRODUCT REVIEWS
// =================================================
export const getProductReviewsService = async (
  productId,
  page = 1,
  limit = 10,
) => {
  const parsedProductId = Number(productId);

  const product = await prisma.product.findUnique({
    where: {
      id: parsedProductId,
    },
    select: {
      id: true,
    },
  });

  if (!product) {
    throw new Error("PRODUCT_NOT_FOUND");
  }

  const [reviews, total, stats] = await Promise.all([
    prisma.review.findMany({
      where: {
        productId: parsedProductId,
      },
      include: {
        user: {
          select: {
            name: true,
            avatar: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      skip: (page - 1) * limit,
      take: limit,
    }),

    prisma.review.count({
      where: {
        productId: parsedProductId,
      },
    }),

    prisma.review.aggregate({
      where: {
        productId: parsedProductId,
      },
      _avg: {
        rating: true,
      },
    }),
  ]);

  return {
    averageRating: Number(stats._avg.rating || 0).toFixed(1),
    reviewCount: total,

    reviews,

    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

// =================================================
// UPDATE REVIEW
// =================================================
export const updateReviewService = async (
  reviewId,
  userId,
  rating,
  comment,
) => {
  const review = await prisma.review.findFirst({
    where: {
      id: Number(reviewId),
      userId: Number(userId),
    },
  });

  if (!review) {
    throw new Error("REVIEW_NOT_FOUND");
  }

  return prisma.review.update({
    where: {
      id: review.id,
    },
    data: {
      rating: Number(rating),
      comment,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          avatar: true,
        },
      },
    },
  });
};

// =================================================
// DELETE REVIEW
// =================================================
export const deleteReviewService = async (reviewId, userId) => {
  const result = await prisma.review.deleteMany({
    where: {
      id: Number(reviewId),
      userId: Number(userId),
    },
  });

  if (result.count === 0) {
    throw new Error("REVIEW_NOT_FOUND");
  }

  return true;
};

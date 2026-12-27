import prisma from "../config/prisma.js";
import { readPreferenceSignals, withRecommendationPopularity } from "./recommendation-signals.js";

const BEHAVIOR_WEIGHTS = {
  VIEW: 1,
  CLICK: 2,
  CART: 4,
  WISHLIST: 5,
  PURCHASE: 10,
};

const MIN_BEHAVIOR_HISTORY = 3;
const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 24;
const TOP_PROFILE_ITEMS = 3;
const AVAILABLE_PRODUCT = {
  isActive: true,
  stock: { gt: 0 },
  sizes: { some: { stock: { gt: 0 } } },
};

const PRODUCT_INCLUDE = {
  images: {
    select: {
      imageUrl: true,
    },
  },
  sizes: {
    select: {
      id: true,
      size: true,
      stock: true,
    },
  },
  category: {
    select: {
      id: true,
      name: true,
    },
  },
  reviews: {
    where: { user: { role: "CUSTOMER" } },
    select: {
      rating: true,
    },
  },
  _count: {
    select: {
      wishlist: { where: { user: { role: "CUSTOMER" } } },
      cartItems: { where: { cart: { user: { role: "CUSTOMER" } } } },
      reviews: { where: { user: { role: "CUSTOMER" } } },
    },
  },
};

const normalizeLimit = (limit, fallback = DEFAULT_LIMIT) => {
  const value = Number(limit);
  const parsedLimit = Number.isFinite(value) && value !== 0 ? Math.floor(value) : fallback;
  return Math.min(Math.max(parsedLimit, 1), MAX_LIMIT);
};

const normalizeText = (value) => {
  return String(value || "").trim().toLowerCase();
};

const addScore = (map, key, score) => {
  if (!key) return;
  map[key] = Number((Number(map[key] || 0) + Number(score || 0)).toFixed(2));
};

const getTopEntries = (map, limit = TOP_PROFILE_ITEMS) => {
  return Object.entries(map)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, limit);
};

const getDaysSince = (date) => {
  if (!date) return 999;

  const value = new Date(date).getTime();
  if (Number.isNaN(value)) return 999;

  const diff = Date.now() - value;
  return diff / (1000 * 60 * 60 * 24);
};

const getRecencyMultiplier = (date) => {
  const days = getDaysSince(date);

  if (days <= 7) return 1.5;
  if (days <= 30) return 1.25;
  if (days <= 90) return 1;
  if (days <= 180) return 0.75;

  return 0.5;
};

const getProductRecencyScore = (product) => {
  const days = getDaysSince(product.createdAt);

  if (days <= 14) return 4;
  if (days <= 30) return 3;
  if (days <= 90) return 1.5;

  return 0;
};

const getAverageRating = (product) => {
  const ratings = product.reviews || [];

  if (ratings.length === 0) return 0;

  const total = ratings.reduce((sum, review) => {
    return sum + Number(review.rating || 0);
  }, 0);

  return Number((total / ratings.length).toFixed(1));
};

const getPopularityScore = (product) => {
  const count = product._count || {};

  const score =
    Number(count.orderItems || 0) * 2.5 +
    Number(count.wishlist || 0) * 1.5 +
    Number(count.cartItems || 0) * 1.2 +
    Number(count.reviews || 0) * 0.8 +
    Number(count.userBehaviors || 0) * 0.2;

  return Math.min(score, 20);
};

const getRatingScore = (product) => {
  const averageRating = getAverageRating(product);

  if (averageRating <= 0) return 0;

  return averageRating * 1.2;
};

const enrichProduct = ({ product, score, reason, source }) => {
  const averageRating = getAverageRating(product);

  return {
    ...product,
    averageRating,
    recommendationScore: Number(score.toFixed(2)),
    recommendationReason: reason,
    recommendationSource: source,
  };
};

const getFallbackReason = (product) => {
  if (product.isFeatured) {
    return "Featured product recommended for new customers.";
  }

  if (Number(product._count?.orderItems || 0) > 0) {
    return "Popular product based on customer purchases.";
  }

  if (Number(product._count?.wishlist || 0) > 0) {
    return "Popular product based on customer wishlists.";
  }

  return "Newest available product.";
};

const scoreFallbackProduct = (product) => {
  let score = 0;

  score += getPopularityScore(product);
  score += getRatingScore(product);
  score += getProductRecencyScore(product);

  if (product.isFeatured) {
    score += 4;
  }

  return score;
};

const getFallbackProducts = async (limit, excludedIds = []) => {
  const parsedLimit = normalizeLimit(limit);

  const products = await prisma.product.findMany({
    where: {
      ...AVAILABLE_PRODUCT,
      ...(excludedIds.length > 0 && { id: { notIn: excludedIds } }),
    },
    include: PRODUCT_INCLUDE,
    orderBy: {
      createdAt: "desc",
    },
    take: parsedLimit * 4,
  });

  const scoredProducts = await withRecommendationPopularity(prisma, products);
  return scoredProducts
    .map((product) =>
      enrichProduct({
        product,
        score: scoreFallbackProduct(product),
        reason: getFallbackReason(product),
        source: "COLD_START",
      }),
    )
    .sort((a, b) => b.recommendationScore - a.recommendationScore)
    .slice(0, parsedLimit);
};

const buildUserPreferenceProfile = (behaviors) => {
  const profile = {
    categoryScores: {},
    brandScores: {},
    genderScores: {},
    actionScores: {},
    interactedProductIds: new Set(),
    weightedPriceTotal: 0,
    totalWeight: 0,
  };

  for (const behavior of behaviors) {
    const product = behavior.product;

    if (!product) continue;

    const baseWeight = BEHAVIOR_WEIGHTS[behavior.actionType] || 0;
    const recencyMultiplier = getRecencyMultiplier(behavior.createdAt);
    const score = baseWeight * recencyMultiplier;

    profile.interactedProductIds.add(product.id);

    addScore(profile.categoryScores, product.categoryId, score);
    addScore(profile.brandScores, normalizeText(product.brand), score);
    addScore(profile.genderScores, normalizeText(product.gender), score);
    addScore(profile.actionScores, behavior.actionType, score);

    profile.weightedPriceTotal += Number(product.price || 0) * score;
    profile.totalWeight += score;
  }

  profile.averagePrice =
    profile.totalWeight > 0
      ? Number((profile.weightedPriceTotal / profile.totalWeight).toFixed(2))
      : 0;

  return profile;
};

const getPriceSimilarityScore = (productPrice, averagePrice) => {
  const price = Number(productPrice || 0);
  const avg = Number(averagePrice || 0);

  if (price <= 0 || avg <= 0) return 0;

  const differencePercent = Math.abs(price - avg) / avg;

  if (differencePercent <= 0.15) return 8;
  if (differencePercent <= 0.3) return 5;
  if (differencePercent <= 0.5) return 2;

  return 0;
};

const getPersonalizedReason = (product, profile) => {
  const categoryScore = Number(profile.categoryScores[product.categoryId] || 0);
  const brandScore = Number(profile.brandScores[normalizeText(product.brand)] || 0);
  const genderScore = Number(profile.genderScores[normalizeText(product.gender)] || 0);

  if (categoryScore >= brandScore && categoryScore >= genderScore && categoryScore > 0) {
    return `Recommended because you often interact with ${product.category?.name || "similar category"} products.`;
  }

  if (brandScore >= genderScore && brandScore > 0) {
    return `Recommended because you showed interest in ${product.brand} products.`;
  }

  if (genderScore > 0) {
    return `Recommended based on your style preference.`;
  }

  return "Recommended based on your shopping behavior.";
};

const scorePersonalizedProduct = (product, profile) => {
  let score = 0;

  const categoryScore = Number(profile.categoryScores[product.categoryId] || 0);
  const brandScore = Number(profile.brandScores[normalizeText(product.brand)] || 0);
  const genderScore = Number(profile.genderScores[normalizeText(product.gender)] || 0);

  score += categoryScore;
  score += brandScore * 0.7;
  score += genderScore * 0.7;
  score += getPriceSimilarityScore(product.price, profile.averagePrice);
  score += getPopularityScore(product);
  score += getRatingScore(product);
  score += getProductRecencyScore(product);

  if (product.isFeatured) {
    score += 3;
  }

  return score;
};

const getCandidateProducts = async (profile, limit) => {
  const parsedLimit = normalizeLimit(limit);
  const interactedIds = Array.from(profile.interactedProductIds);

  const topCategoryIds = getTopEntries(profile.categoryScores).map(([id]) =>
    Number(id),
  );

  const topBrands = getTopEntries(profile.brandScores)
    .map(([brand]) => brand)
    .filter(Boolean);

  const topGenders = getTopEntries(profile.genderScores)
    .map(([gender]) => gender)
    .filter(Boolean);

  const orConditions = [];

  if (topCategoryIds.length > 0) {
    orConditions.push({
      categoryId: {
        in: topCategoryIds,
      },
    });
  }

  if (topBrands.length > 0) {
    orConditions.push({
      brand: {
        in: topBrands,
      },
    });
  }

  if (topGenders.length > 0) {
    orConditions.push({
      gender: {
        in: topGenders,
      },
    });
  }

  const where = {
    ...AVAILABLE_PRODUCT,
    ...(interactedIds.length > 0 && {
      id: {
        notIn: interactedIds,
      },
    }),
    ...(orConditions.length > 0 && {
      OR: orConditions,
    }),
  };

  const products = await prisma.product.findMany({
    where,
    include: PRODUCT_INCLUDE,
    orderBy: {
      createdAt: "desc",
    },
    take: parsedLimit * 8,
  });

  if (products.length >= parsedLimit) {
    return products;
  }

  const existingIds = products.map((product) => product.id);

  const extraProducts = await prisma.product.findMany({
    where: {
      ...AVAILABLE_PRODUCT,
      id: {
        notIn: [...interactedIds, ...existingIds],
      },
    },
    include: PRODUCT_INCLUDE,
    orderBy: {
      createdAt: "desc",
    },
    take: parsedLimit * 4,
  });

  return [...products, ...extraProducts];
};

export const getRecommendationsService = async (userId, limit = DEFAULT_LIMIT) => {
  const parsedLimit = normalizeLimit(limit);

  const behaviors = await readPreferenceSignals(prisma, userId);

  if (behaviors.length < MIN_BEHAVIOR_HISTORY) {
    return getFallbackProducts(parsedLimit);
  }

  const profile = buildUserPreferenceProfile(behaviors);
  const candidates = await getCandidateProducts(profile, parsedLimit);

  if (candidates.length === 0) {
    return getFallbackProducts(parsedLimit);
  }

  const scoredProducts = await withRecommendationPopularity(prisma, candidates);
  return scoredProducts
    .map((product) =>
      enrichProduct({
        product,
        score: scorePersonalizedProduct(product, profile),
        reason: getPersonalizedReason(product, profile),
        source: "PERSONALIZED",
      }),
    )
    .sort((a, b) => b.recommendationScore - a.recommendationScore)
    .slice(0, parsedLimit);
};

const getRelatedReason = (currentProduct, candidate) => {
  if (candidate.categoryId === currentProduct.categoryId) {
    return `Related because it is also in ${candidate.category?.name || "the same category"}.`;
  }

  if (
    normalizeText(candidate.brand) &&
    normalizeText(candidate.brand) === normalizeText(currentProduct.brand)
  ) {
    return `Related because it is from the same brand.`;
  }

  if (
    normalizeText(candidate.gender) &&
    normalizeText(candidate.gender) === normalizeText(currentProduct.gender)
  ) {
    return "Related because it matches the same style group.";
  }

  return "Related product with similar style and price.";
};

const scoreRelatedProduct = (currentProduct, candidate) => {
  let score = 0;

  if (candidate.categoryId === currentProduct.categoryId) {
    score += 16;
  }

  if (
    normalizeText(candidate.brand) &&
    normalizeText(candidate.brand) === normalizeText(currentProduct.brand)
  ) {
    score += 7;
  }

  if (
    normalizeText(candidate.gender) &&
    normalizeText(candidate.gender) === normalizeText(currentProduct.gender)
  ) {
    score += 6;
  }

  score += getPriceSimilarityScore(candidate.price, currentProduct.price);
  score += getPopularityScore(candidate);
  score += getRatingScore(candidate);
  score += getProductRecencyScore(candidate);

  if (candidate.isFeatured) {
    score += 2;
  }

  return score;
};

export const getRelatedProductsService = async (
  productId,
  limit = DEFAULT_LIMIT,
) => {
  const parsedLimit = normalizeLimit(limit);

  const parsedId = Number(productId);
  if (!/^\d+$/.test(String(productId)) || !Number.isSafeInteger(parsedId) || parsedId < 1 || parsedId > 2147483647) {
    throw new Error("INVALID_PRODUCT_ID");
  }
  const currentProduct = await prisma.product.findUnique({
    where: {
      id: parsedId,
    },
    select: {
      id: true,
      isActive: true,
      categoryId: true,
      brand: true,
      gender: true,
      price: true,
    },
  });

  if (!currentProduct?.isActive) {
    throw new Error("PRODUCT_NOT_FOUND");
  }

  const price = Number(currentProduct.price || 0);
  const minPrice = price > 0 ? price * 0.6 : undefined;
  const maxPrice = price > 0 ? price * 1.4 : undefined;

  const orConditions = [
    {
      categoryId: currentProduct.categoryId,
    },
  ];

  if (currentProduct.brand) {
    orConditions.push({
      brand: currentProduct.brand,
    });
  }

  if (currentProduct.gender) {
    orConditions.push({
      gender: currentProduct.gender,
    });
  }

  if (minPrice !== undefined && maxPrice !== undefined) {
    orConditions.push({
      price: {
        gte: minPrice,
        lte: maxPrice,
      },
    });
  }

  const candidates = await prisma.product.findMany({
    where: {
      ...AVAILABLE_PRODUCT,
      id: {
        not: Number(productId),
      },
      OR: orConditions,
    },
    include: PRODUCT_INCLUDE,
    orderBy: {
      createdAt: "desc",
    },
    take: parsedLimit * 8,
  });

  if (candidates.length === 0) {
    return getFallbackProducts(parsedLimit, [currentProduct.id]);
  }

  const scoredProducts = await withRecommendationPopularity(prisma, candidates);
  return scoredProducts
    .map((product) =>
      enrichProduct({
        product,
        score: scoreRelatedProduct(currentProduct, product),
        reason: getRelatedReason(currentProduct, product),
        source: "RELATED",
      }),
    )
    .sort((a, b) => b.recommendationScore - a.recommendationScore)
    .slice(0, parsedLimit);
};

export const getRecommendationStatsService = async () => {
  const behaviors = await prisma.userBehavior.findMany({
    include: {
      product: {
        select: {
          id: true,
          name: true,
          categoryId: true,
          category: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });

  const actionCounts = {
    VIEW: 0,
    CLICK: 0,
    CART: 0,
    WISHLIST: 0,
    PURCHASE: 0,
  };

  const productMap = {};
  const categoryMap = {};

  for (const behavior of behaviors) {
    const weight = BEHAVIOR_WEIGHTS[behavior.actionType] || 0;

    actionCounts[behavior.actionType] =
      Number(actionCounts[behavior.actionType] || 0) + 1;

    if (behavior.product) {
      const productId = behavior.product.id;

      if (!productMap[productId]) {
        productMap[productId] = {
          productId,
          productName: behavior.product.name,
          interactions: 0,
          weightedScore: 0,
        };
      }

      productMap[productId].interactions += 1;
      productMap[productId].weightedScore += weight;
    }

    if (behavior.product?.category) {
      const category = behavior.product.category;

      if (!categoryMap[category.id]) {
        categoryMap[category.id] = {
          categoryId: category.id,
          categoryName: category.name,
          interactions: 0,
          weightedScore: 0,
        };
      }

      categoryMap[category.id].interactions += 1;
      categoryMap[category.id].weightedScore += weight;
    }
  }

  const topProducts = Object.values(productMap)
    .map((item) => ({
      ...item,
      weightedScore: Number(item.weightedScore.toFixed(2)),
    }))
    .sort((a, b) => b.weightedScore - a.weightedScore)
    .slice(0, 5);

  const topCategories = Object.values(categoryMap)
    .map((item) => ({
      ...item,
      weightedScore: Number(item.weightedScore.toFixed(2)),
    }))
    .sort((a, b) => b.weightedScore - a.weightedScore)
    .slice(0, 5);

  return {
    totalBehaviors: behaviors.length,
    views: actionCounts.VIEW,
    clicks: actionCounts.CLICK,
    carts: actionCounts.CART,
    wishlists: actionCounts.WISHLIST,
    purchases: actionCounts.PURCHASE,
    behaviorWeights: BEHAVIOR_WEIGHTS,
    topProducts,
    topCategories,
  };
};
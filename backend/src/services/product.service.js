import prisma from "../config/prisma.js";
import { UNSPECIFIED_COLOR, withProductLock } from "./productColor.service.js";

import {
  assertExistingDiscountFits,
  productDiscountPriceVnd,
  productPriceVnd,
} from "../utils/product-pricing.js";
import { productMoneyForApi } from "../utils/product-api-money.js";

const getDiscountPercent = (price, discountPrice) => {
  const basePrice = Number(price);
  const salePrice = Number(discountPrice);

  if (!basePrice || !salePrice || salePrice >= basePrice) {
    return null;
  }

  return Number((((basePrice - salePrice) / basePrice) * 100).toFixed(2));
};


const attachDiscountPercent = (product) => {
  if (!product) return product;

  return {
    ...productMoneyForApi(product),
    discountPercent: getDiscountPercent(
      product.price,
      product.discountPrice
    ),
  };
};


const attachDiscountPercentList = (products) =>
  products.map((product) => attachDiscountPercent(product));

// =================================================
// CREATE PRODUCT
// =================================================
export const createProductService = async (data) => {
  const categoryId = Number(data.categoryId);
  const discountPrice = productDiscountPriceVnd(data.price, data);

  const category = await prisma.category.findUnique({
    where: { id: categoryId },
  });

  if (!category) {
    throw new Error("CATEGORY_NOT_FOUND");
  }

  return prisma.product.create({
    data: {
      name: data.name,
      description: data.description,
      price: productPriceVnd(data.price),
      discountPrice,
      stock: Number(data.stock),
      categoryId,
      brand: data.brand,
      gender: data.gender,
      isFeatured: data.isFeatured ?? false,
      colors: { create: { key: UNSPECIFIED_COLOR } },
      images: {
        create: (data.images || []).map((url) => ({
          imageUrl: url,
        })),
      },
    },
    include: {
      category: true,
      images: true,
    },
  }).then(attachDiscountPercent);
};

// =================================================
// GET ALL PRODUCTS
// =================================================
// =================================================
// GET ALL PRODUCTS
// =================================================
export const getProductsService = async (query) => {
  const {
    search,
    category,
    gender,
    brand,
    featured,
    filterType,
    sale,
    hasBrand,
    includeInactive,
    sort,
    page = 1,
    limit = 12,
  } = query;

  const where = includeInactive === "true" ? {} : { isActive: true };
  const andConditions = [];

  if (search) {
    where.name = {
      contains: search,
    };
  }

  if (category) {
    where.categoryId = Number(category);
  }

  if (gender) {
    const collection = typeof gender === "string" ? gender.toUpperCase() : null;
    where.gender = collection === "MEN" || collection === "WOMEN"
      ? { in: [collection, "UNISEX"] }
      : gender;
  }

  if (brand) {
    where.brand = {
      contains: brand,
    };
  }

  if (hasBrand === "true") {
    andConditions.push(
      {
        brand: {
          not: null,
        },
      },
      {
        brand: {
          not: "",
        },
      },
    );
  }

  if (featured === "true") {
    where.isFeatured = true;
  }

  if (filterType === "sale" || sale === "true") {
    where.discountPrice = {
      gt: 0,
      lt: prisma.product.fields.price,
    };
  }

  let orderBy = {
    createdAt: "desc",
  };

  if (sort === "price_asc") {
    orderBy = {
      price: "asc",
    };
  }

  if (sort === "price_desc") {
    orderBy = {
      price: "desc",
    };
  }

  if (sort === "newest") {
    orderBy = {
      createdAt: "desc",
    };
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  const parsedPage = Math.max(Number(page) || 1, 1);
  const parsedLimit = Math.min(Math.max(Number(limit) || 12, 1), 100);

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: true,
        images: true,
      },
      orderBy,
      skip: (parsedPage - 1) * parsedLimit,
      take: parsedLimit,
    }),

    prisma.product.count({
      where,
    }),
  ]);

  return {
    products: attachDiscountPercentList(products),
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total,
      pages: Math.ceil(total / parsedLimit),
    },
  };
};

// =================================================
// GET PRODUCT BY ID
// =================================================
export const getProductByIdService = async (id) => {
  const product = await prisma.product.findUnique({
    where: {
      id: Number(id),
    },
    include: {
      category: true,
      images: { orderBy: { id: "asc" } },
      colors: { orderBy: { id: "asc" } },
      sizes: { include: { color: true }, orderBy: { id: "asc" } },
      reviews: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              avatar: true,
            },
          },
        },
      },
    },
  });

  if (!product) {
    throw new Error("PRODUCT_NOT_FOUND");
  }

  return attachDiscountPercent(product);
};

// =================================================
// UPDATE PRODUCT
// =================================================
export const updateProductService = (id, data) => {
  const productId = Number(id);
  return withProductLock(productId, tx => updateLockedProduct(tx, productId, data));
};

async function updateLockedProduct(tx, productId, data) {
  const existingProduct = await tx.product.findUnique({
    where: {
      id: productId,
    },
  });

  if (!existingProduct) {
    throw new Error("PRODUCT_NOT_FOUND");
  }

  if (data.categoryId !== undefined) {
    const category = await tx.category.findUnique({
      where: {
        id: Number(data.categoryId),
      },
    });

    if (!category) {
      throw new Error("CATEGORY_NOT_FOUND");
    }
  }

  const priceIsChanging = data.price !== undefined;
  const discountIsChanging =
    data.discountPercent !== undefined || data.discountPrice !== undefined;

  if (priceIsChanging && !discountIsChanging) {
    assertExistingDiscountFits(productPriceVnd(data.price), existingProduct.discountPrice);
  }

  // Size-backed products change parent stock only via the inventory endpoints.
  const hasSizes = data.stock !== undefined && await tx.productSize.count({ where: { productId } });
  const updateData = {
    ...(data.name !== undefined && {
      name: data.name,
    }),

    ...(data.description !== undefined && {
      description: data.description,
    }),

    ...(data.price !== undefined && {
      price: productPriceVnd(data.price),
    }),

    ...((data.discountPercent !== undefined || data.discountPrice !== undefined) && {
      discountPrice: productDiscountPriceVnd(
        data.price ?? existingProduct.price,
        data,
      ),
    }),

    ...(data.stock !== undefined && !hasSizes && {
      stock: Number(data.stock),
    }),

    ...(data.categoryId !== undefined && {
      categoryId: Number(data.categoryId),
    }),

    ...(data.brand !== undefined && {
      brand: data.brand,
    }),

    ...(data.gender !== undefined && {
      gender: data.gender,
    }),

    ...(data.isFeatured !== undefined && {
      isFeatured: data.isFeatured,
    }),
  };

  if (Array.isArray(data.images)) {
    // Keep retained image IDs and color assignments from the size-only editor.
    const existing = await tx.productImage.findMany({ where: { productId }, orderBy: { id: "asc" } });
    const unmatched = new Map(existing.map(image => [image.id, image]));
    const added = [];
    for (const url of data.images) {
      const imageUrl = String(url || "").trim();
      if (!imageUrl) continue;
      const match = [...unmatched.values()].find(image => image.imageUrl === imageUrl);
      if (match) unmatched.delete(match.id);
      else added.push({ productId, imageUrl });
    }
    if (unmatched.size) await tx.productImage.deleteMany({ where: { productId, id: { in: [...unmatched.keys()] } } });
    if (added.length) await tx.productImage.createMany({ data: added });
  }
  return tx.product.update({
    where: { id: productId },
    data: updateData,
    include: { category: true, images: { orderBy: { id: "asc" } }, colors: true },
  }).then(attachDiscountPercent);
}

// =================================================
// DELETE PRODUCT
// =================================================
export const deleteProductService = async (id) => {
  const productId = Number(id);

  try {
    // Soft Delete
    await prisma.product.update({
      where: {
        id: productId,
      },
      data: {
        isActive: false, 
      }
    });

    return true;
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("PRODUCT_NOT_FOUND");
    }

    throw error;
  }
};

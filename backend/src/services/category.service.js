import prisma from "../config/prisma.js";

export const createCategoryService = async ({ name, description }) => {
  const existing = await prisma.category.findFirst({
    where: {
      name: name.trim(),
    },
  });

  if (existing) {
    throw new Error("CATEGORY_EXISTS");
  }

  const category = await prisma.category.create({
    data: {
      name: name.trim(),
      description,
    },
    include: {
      _count: {
        select: {
          products: true,
        },
      },
    },
  });

  return category;
};

export const getCategoriesService = async () => {
  const categories = await prisma.category.findMany({
    include: {
      _count: {
        select: {
          products: true,
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });

  return categories;
};

export const updateCategoryService = async ({ id, name, description }) => {
  try {
    const category = await prisma.category.update({
      where: {
        id: Number(id),
      },
      data: {
        name,
        description,
      },
      include: {
        _count: {
          select: {
            products: true,
          },
        },
      },
    });

    return category;
  } catch (error) {
    // FIX: Catch the Prisma missing record error cleanly
    if (error.code === "P2025") {
      throw new Error("CATEGORY_NOT_FOUND");
    }
    throw error;
  }
};

export const deleteCategoryService = async ({ id }) => {
  try {
    await prisma.category.delete({
      where: {
        id: Number(id),
      },
    });
  } catch (error) {
    // FIX: Catch the Prisma missing record error cleanly
    if (error.code === "P2025") {
      throw new Error("CATEGORY_NOT_FOUND");
    }
    throw error;
  }
};

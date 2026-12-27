import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const BACKEND_ORIGIN = process.env.BACKEND_ORIGIN || "http://localhost:5000";

const normalizeUploadUrl = (imageUrl) => {
  if (!imageUrl) return null;

  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
    return imageUrl;
  }

  if (imageUrl.startsWith("/uploads/")) {
    return `${BACKEND_ORIGIN}${imageUrl}`;
  }

  return imageUrl;
};

const byName = (items) =>
  new Map(items.map((item) => [item.name.toLowerCase(), item]));

const publicContentWhere = () => {
  const now = new Date();

  return {
    isActive: true,
    status: "PUBLISHED",
    AND: [
      {
        OR: [{ startAt: null }, { startAt: { lte: now } }],
      },
      {
        OR: [{ endAt: null }, { endAt: { gte: now } }],
      },
    ],
  };
};

const getCategoryPath = (categoriesByName, categoryName, fallbackPath) => {
  const category = categoriesByName.get(categoryName.toLowerCase());

  return category ? `/products?category=${category.id}` : fallbackPath;
};

const getFirstHomepageImage = (contents, section) => {
  const match = contents.find(
    (content) => content.section === section && content.imageUrl,
  );

  return normalizeUploadUrl(match?.imageUrl);
};

const getUploadedProductImages = async () => {
  const images = await prisma.productImage.findMany({
    where: {
      imageUrl: {
        contains: "/uploads/products/",
      },
    },
    include: {
      product: {
        select: {
          gender: true,
          category: {
            select: {
              name: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return images.map((image) => ({
    ...image,
    imageUrl: normalizeUploadUrl(image.imageUrl),
  }));
};

const buildImageLookups = (productImages) => {
  const byCategory = new Map();
  const byGender = new Map();

  for (const image of productImages) {
    const categoryName = image.product?.category?.name?.toLowerCase();
    const gender = image.product?.gender?.toLowerCase();

    if (categoryName && !byCategory.has(categoryName)) {
      byCategory.set(categoryName, image.imageUrl);
    }

    if (gender && !byGender.has(gender)) {
      byGender.set(gender, image.imageUrl);
    }
  }

  return { byCategory, byGender };
};

const upsertHomepageContent = async (data) => {
  const existing = await prisma.homepageContent.findFirst({
    where: {
      section: data.section,
      title: data.title,
    },
    orderBy: {
      id: "asc",
    },
  });

  if (existing) {
    return prisma.homepageContent.update({
      where: {
        id: existing.id,
      },
      data,
    });
  }

  return prisma.homepageContent.create({ data });
};

const publishSaleBanner = async (imageUrl) => {
  const saleBanner = {
    section: "SALE_BANNER",
    status: "PUBLISHED",
    title: "MID YEAR SALE",
    eyebrow: "Limited Time",
    description: "Save on selected styles from the current NexStyle catalog.",
    imageUrl,
    ctaLabel: "Shop Sale",
    ctaLink: "/sale",
    secondaryCtaLabel: null,
    secondaryCtaLink: null,
    displayOrder: 1,
    isActive: true,
    startAt: null,
    endAt: null,
  };

  const existingSale = await prisma.homepageContent.findFirst({
    where: {
      section: "SALE_BANNER",
    },
    orderBy: {
      id: "asc",
    },
  });

  if (existingSale) {
    return prisma.homepageContent.update({
      where: {
        id: existingSale.id,
      },
      data: saleBanner,
    });
  }

  return prisma.homepageContent.create({ data: saleBanner });
};

async function main() {
  const [categories, homepageImages, uploadedProductImages] = await Promise.all([
    prisma.category.findMany({
      orderBy: {
        name: "asc",
      },
    }),
    prisma.homepageContent.findMany({
      where: {
        imageUrl: {
          not: null,
        },
      },
      orderBy: {
        displayOrder: "asc",
      },
    }),
    getUploadedProductImages(),
  ]);

  const categoriesByName = byName(categories);
  const { byCategory, byGender } = buildImageLookups(uploadedProductImages);
  const heroImage = getFirstHomepageImage(homepageImages, "HERO");
  const existingSaleImage = getFirstHomepageImage(homepageImages, "SALE_BANNER");
  const saleImage = existingSaleImage || heroImage || uploadedProductImages[0]?.imageUrl || null;
  const womenImage = byGender.get("women") || byCategory.get("women") || heroImage;
  const menImage = byGender.get("men") || byCategory.get("men") || heroImage;
  const tshirtImage = byCategory.get("t-shirts") || uploadedProductImages[0]?.imageUrl || heroImage;
  const sneakerImage = byCategory.get("sneaker") || saleImage;

  const basePublishFields = {
    status: "PUBLISHED",
    isActive: true,
    startAt: null,
    endAt: null,
  };

  const saleBanner = await publishSaleBanner(saleImage);

  const categoryCards = [
    {
      section: "CATEGORY_CARD",
      title: "Women",
      eyebrow: "Shop by Category",
      description: "Clothing and fashion products for women.",
      imageUrl: womenImage,
      ctaLabel: "Shop Women",
      ctaLink: "/women",
      displayOrder: 1,
      ...basePublishFields,
    },
    {
      section: "CATEGORY_CARD",
      title: "Men",
      eyebrow: "Shop by Category",
      description: "Clothing and fashion products for men.",
      imageUrl: menImage,
      ctaLabel: "Shop Men",
      ctaLink: "/men",
      displayOrder: 2,
      ...basePublishFields,
    },
    {
      section: "CATEGORY_CARD",
      title: "T-Shirts",
      eyebrow: "Shop by Category",
      description: "Everyday T-shirts and graphic tops from the product catalog.",
      imageUrl: tshirtImage,
      ctaLabel: "Shop T-Shirts",
      ctaLink: getCategoryPath(categoriesByName, "T-Shirts", "/products"),
      displayOrder: 3,
      ...basePublishFields,
    },
    {
      section: "CATEGORY_CARD",
      title: "Sneakers",
      eyebrow: "Shop by Category",
      description: "Top quality sneakers from the current product catalog.",
      imageUrl: sneakerImage,
      ctaLabel: "Shop Sneakers",
      ctaLink: getCategoryPath(categoriesByName, "Sneaker", "/products"),
      displayOrder: 4,
      ...basePublishFields,
    },
    {
      section: "CATEGORY_CARD",
      title: "New Arrivals",
      eyebrow: "Shop by Category",
      description: "Recently added products and latest fashion items.",
      imageUrl: heroImage || uploadedProductImages[0]?.imageUrl || null,
      ctaLabel: "Shop New Arrivals",
      ctaLink: "/new-arrivals",
      displayOrder: 5,
      ...basePublishFields,
    },
    {
      section: "CATEGORY_CARD",
      title: "Sale",
      eyebrow: "Shop by Category",
      description: "Discounted products and special offers.",
      imageUrl: saleImage,
      ctaLabel: "Shop Sale",
      ctaLink: "/sale",
      displayOrder: 6,
      ...basePublishFields,
    },
  ];

  const collectionCards = [
    {
      section: "COLLECTION_CARD",
      title: "New Season Essentials",
      eyebrow: "Collection",
      description: "Freshly published products and new arrivals for the season.",
      imageUrl: heroImage || null,
      ctaLabel: "Explore",
      ctaLink: "/new-arrivals",
      displayOrder: 1,
      ...basePublishFields,
    },
    {
      section: "COLLECTION_CARD",
      title: "Sale Picks",
      eyebrow: "Collection",
      description: "Discounted styles currently available in the backend catalog.",
      imageUrl: saleImage,
      ctaLabel: "Shop Sale",
      ctaLink: "/sale",
      displayOrder: 2,
      ...basePublishFields,
    },
    {
      section: "COLLECTION_CARD",
      title: "Everyday T-Shirts",
      eyebrow: "Collection",
      description: "Easy graphic tops and daily essentials.",
      imageUrl: tshirtImage,
      ctaLabel: "Shop T-Shirts",
      ctaLink: getCategoryPath(categoriesByName, "T-Shirts", "/products"),
      displayOrder: 3,
      ...basePublishFields,
    },
    {
      section: "COLLECTION_CARD",
      title: "Sneaker Edit",
      eyebrow: "Collection",
      description: "Casual shoes and sneaker styles for daily outfits.",
      imageUrl: sneakerImage,
      ctaLabel: "Shop Sneakers",
      ctaLink: getCategoryPath(categoriesByName, "Sneaker", "/products"),
      displayOrder: 4,
      ...basePublishFields,
    },
    {
      section: "COLLECTION_CARD",
      title: "Women Highlights",
      eyebrow: "Collection",
      description: "Curated women styles from the active catalog.",
      imageUrl: womenImage,
      ctaLabel: "Shop Women",
      ctaLink: "/women",
      displayOrder: 5,
      ...basePublishFields,
    },
    {
      section: "COLLECTION_CARD",
      title: "Men Essentials",
      eyebrow: "Collection",
      description: "Core men styles ready for checkout.",
      imageUrl: menImage,
      ctaLabel: "Shop Men",
      ctaLink: "/men",
      displayOrder: 6,
      ...basePublishFields,
    },
  ];

  const savedCategoryCards = [];
  const savedCollectionCards = [];

  for (const card of categoryCards) {
    savedCategoryCards.push(await upsertHomepageContent(card));
  }

  for (const card of collectionCards) {
    savedCollectionCards.push(await upsertHomepageContent(card));
  }

  const liveSectionCounts = await prisma.homepageContent.groupBy({
    by: ["section"],
    where: publicContentWhere(),
    _count: {
      _all: true,
    },
    orderBy: {
      section: "asc",
    },
  });

  console.log(
    JSON.stringify(
      {
        saleBanner: {
          id: saleBanner.id,
          title: saleBanner.title,
          status: saleBanner.status,
          isActive: saleBanner.isActive,
          startAt: saleBanner.startAt,
          endAt: saleBanner.endAt,
        },
        categoryCards: savedCategoryCards.map((card) => ({
          id: card.id,
          title: card.title,
          ctaLink: card.ctaLink,
          imageUrl: card.imageUrl,
        })),
        collectionCards: savedCollectionCards.map((card) => ({
          id: card.id,
          title: card.title,
          ctaLink: card.ctaLink,
          imageUrl: card.imageUrl,
        })),
        liveSectionCounts: liveSectionCounts.map((section) => ({
          section: section.section,
          count: section._count._all,
        })),
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

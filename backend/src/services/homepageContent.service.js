import prisma from "../config/prisma.js";
import { parseBusinessTimestamp } from "../utils/business-time.js";

export const HOMEPAGE_SECTIONS = [
  "HERO",
  "SALE_BANNER",
  "CATEGORY_CARD",
  "COLLECTION_CARD",
];

export const HOMEPAGE_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"];

const normalizeText = (value, maxLength = 191) => {
  const text = String(value || "").trim();

  if (!text) return null;

  return text.slice(0, maxLength);
};

const normalizeLongText = (value) => {
  const text = String(value || "").trim();

  return text || null;
};

const normalizeSection = (value) => {
  return String(value || "").trim().toUpperCase();
};

const normalizeStatus = (value) => {
  return String(value || "PUBLISHED")
    .trim()
    .toUpperCase();
};

const normalizeBoolean = (value, fallback = true) => {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.toLowerCase() === "true";
  return Boolean(value);
};

const normalizeDate = (value) => {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;

  return parseBusinessTimestamp(value) ?? "INVALID_DATE";
};

const buildHomepagePayload = (data, partial = false, saved = {}) => {
  const section = normalizeSection(data.section);
  const status = normalizeStatus(data.status);
  const startAt = normalizeDate(data.startAt);
  const endAt = normalizeDate(data.endAt);
  const errors = {};

  if (!partial || data.section !== undefined) {
    if (!HOMEPAGE_SECTIONS.includes(section)) {
      errors.section = "Invalid homepage content section.";
    }
  }

  if (!partial || data.title !== undefined) {
    if (!String(data.title || "").trim()) {
      errors.title = "Title is required.";
    }
  }

  if (!partial || data.status !== undefined) {
    if (!HOMEPAGE_STATUSES.includes(status)) {
      errors.status = "Invalid homepage content status.";
    }
  }

  if (startAt === "INVALID_DATE") {
    errors.startAt = "Start date is invalid.";
  }

  if (endAt === "INVALID_DATE") {
    errors.endAt = "End date is invalid.";
  }

  const effectiveStart = startAt === undefined ? saved.startAt : startAt;
  const effectiveEnd = endAt === undefined ? saved.endAt : endAt;
  if (effectiveStart instanceof Date && effectiveEnd instanceof Date && effectiveStart > effectiveEnd) {
    errors.endAt = "End date must be after the start date.";
  }

  if (Object.keys(errors).length > 0) {
    const error = new Error("INVALID_HOMEPAGE_CONTENT");
    error.errors = errors;
    throw error;
  }

  return {
    section: data.section !== undefined ? section : undefined,
    status: data.status !== undefined ? status : undefined,
    title:
      data.title !== undefined ? normalizeText(data.title) : undefined,
    eyebrow:
      data.eyebrow !== undefined ? normalizeText(data.eyebrow) : undefined,
    description:
      data.description !== undefined
        ? normalizeLongText(data.description)
        : undefined,
    imageUrl:
      data.imageUrl !== undefined ? normalizeLongText(data.imageUrl) : undefined,
    ctaLabel:
      data.ctaLabel !== undefined ? normalizeText(data.ctaLabel) : undefined,
    ctaLink:
      data.ctaLink !== undefined ? normalizeLongText(data.ctaLink) : undefined,
    secondaryCtaLabel:
      data.secondaryCtaLabel !== undefined
        ? normalizeText(data.secondaryCtaLabel)
        : undefined,
    secondaryCtaLink:
      data.secondaryCtaLink !== undefined
        ? normalizeLongText(data.secondaryCtaLink)
        : undefined,
    displayOrder:
      data.displayOrder !== undefined
        ? Number(data.displayOrder || 0)
        : undefined,
    isActive:
      data.isActive !== undefined
        ? normalizeBoolean(data.isActive)
        : undefined,
    startAt: data.startAt !== undefined ? startAt : undefined,
    endAt: data.endAt !== undefined ? endAt : undefined,
  };
};

const getHomepageContentOrder = () => [
  {
    section: "asc",
  },
  {
    displayOrder: "asc",
  },
  {
    createdAt: "asc",
  },
];

export const getPublicHomepageContentService = async () => {
  const now = new Date();

  return prisma.homepageContent.findMany({
    where: {
      isActive: true,
      status: "PUBLISHED",
      AND: [
        {
          OR: [
            {
              startAt: null,
            },
            {
              startAt: {
                lte: now,
              },
            },
          ],
        },
        {
          OR: [
            {
              endAt: null,
            },
            {
              endAt: {
                gte: now,
              },
            },
          ],
        },
      ],
    },
    orderBy: getHomepageContentOrder(),
  });
};

export const getAdminHomepageContentService = async () => {
  return prisma.homepageContent.findMany({
    orderBy: getHomepageContentOrder(),
  });
};

export const createHomepageContentService = async (data) => {
  const payload = buildHomepagePayload(data);

  return prisma.homepageContent.create({
    data: payload,
  });
};

export const updateHomepageContentService = async (id, data) => {
  const singleBoundary = (data.startAt !== undefined) !== (data.endAt !== undefined);
  const saved = singleBoundary ? await prisma.homepageContent.findUnique({
    where: { id: Number(id) }, select: { startAt: true, endAt: true },
  }) : undefined;
  const payload = buildHomepagePayload(data, true, saved ?? undefined);

  try {
    return await prisma.homepageContent.update({
      where: {
        id: Number(id),
      },
      data: payload,
    });
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("HOMEPAGE_CONTENT_NOT_FOUND");
    }

    throw error;
  }
};

export const deleteHomepageContentService = async (id) => {
  try {
    await prisma.homepageContent.delete({
      where: {
        id: Number(id),
      },
    });

    return true;
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("HOMEPAGE_CONTENT_NOT_FOUND");
    }

    throw error;
  }
};
